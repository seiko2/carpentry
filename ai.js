import { GoogleGenAI, Type } from '@google/genai';
import { fail, json } from './auth.js';

function getClient(env) {
  const apiKey = String(env.GEMINI_API_KEY ?? (typeof process !== 'undefined' ? process.env?.GEMINI_API_KEY : '') ?? '').trim();
  if (!apiKey) {
    fail('The AI workshop assistant needs a Gemini API key configured in Settings > Secrets.', 503);
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build'
      }
    }
  });
}

function cleanText(val, max = 1200) {
  if (typeof val !== 'string' || val.includes('\0') || !val.trim() || val.length > max) return '';
  return val.trim();
}

function mapGeminiError(error) {
  const msg = String(error?.message || error || '');
  const code = Number(error?.code || error?.statusCode || error?.status || 0);
  if (code === 400 || msg.includes('API_KEY_INVALID') || msg.includes('INVALID_ARGUMENT')) {
    return Object.assign(new Error('Gemini request could not be processed. Check the API key in Settings > Secrets.'), { status: 400 });
  }
  if (code === 403 || msg.includes('PERMISSION_DENIED')) {
    return Object.assign(new Error('Gemini API access denied. Check your API key in Settings > Secrets.'), { status: 403 });
  }
  if (code === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
    return Object.assign(new Error('AI assistant is busy right now. Please try again in a moment.'), { status: 429 });
  }
  if (code === 503 && msg.includes('Settings > Secrets')) {
    return error;
  }
  if (code === 503 || msg.includes('UNAVAILABLE') || msg.includes('high demand')) {
    return Object.assign(new Error('The AI studio is experiencing brief high demand. Please try again in a moment.'), { status: 503 });
  }
  return Object.assign(new Error('The AI workshop assistant is temporarily unavailable. Please try again.'), { status: 502 });
}

async function generateWithRetry(fn) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await fn();
    } catch (error) {
      const code = Number(error?.code || error?.statusCode || error?.status || 0);
      const msg = String(error?.message || error || '');
      if (attempt === 0 && (code === 503 || msg.includes('UNAVAILABLE') || msg.includes('high demand'))) {
        await new Promise(r => setTimeout(r, 900));
        continue;
      }
      throw error;
    }
  }
}

async function workshopContext(db) {
  const [productsRes, settings] = await Promise.all([
    db.prepare('SELECT id, name, category, description, price FROM products ORDER BY rowid').all(),
    db.prepare('SELECT delivery, checkout, pickup FROM settings WHERE id=1').first()
  ]);
  const catalogueLines = (productsRes?.results || []).map(p =>
    `- ${p.name} (${p.category}): ${p.price ? 'UGX ' + Number(p.price).toLocaleString('en-UG') : 'Custom quote on request'}. ${p.description}`
  ).join('\n');
  const deliveryText = settings?.delivery == null
    ? 'Workshop pickup only (delivery fee not currently enabled).'
    : settings.delivery === 0
      ? 'Free delivery available across supported areas.'
      : 'Delivery fee: UGX ' + Number(settings.delivery).toLocaleString('en-UG') + '.';
  return {
    catalogueLines,
    deliveryText,
    pickupText: settings?.pickup || 'Contact the workshop to arrange pickup.',
    checkoutText: settings?.checkout || ''
  };
}

function detectAssistantMode(requestedMode, lastMessageText) {
  if (requestedMode === 'maps' || requestedMode === 'search' || requestedMode === 'workshop') {
    return requestedMode;
  }
  const q = String(lastMessageText || '').toLowerCase();
  if (/\b(map|maps|route|directions|where is|distance|near me|nearby|delivery zone|entebbe|wakiso|kampala|jinja|kololo|ntinda|nakasero|muyenga|showroom|pickup location)\b/.test(q)) {
    return 'maps';
  }
  if (/\b(search|web|latest|trend|compare|climate|humidity|termite|import|standard|international|how to care|maintenance|oil vs lacquer)\b/.test(q)) {
    return 'search';
  }
  return 'workshop';
}

function extractGroundingSources(response) {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set();
  const sources = [];
  for (const chunk of chunks) {
    if (chunk?.maps?.uri) {
      const uri = String(chunk.maps.uri);
      if (seen.has(uri)) continue;
      seen.add(uri);
      const snippets = Array.isArray(chunk.maps.placeAnswerSources?.reviewSnippets)
        ? chunk.maps.placeAnswerSources.reviewSnippets.map(r => r?.content).filter(Boolean).slice(0, 2)
        : [];
      sources.push({
        kind: 'maps',
        title: String(chunk.maps.title || 'Google Maps Location'),
        uri,
        snippets
      });
    } else if (chunk?.web?.uri) {
      const uri = String(chunk.web.uri);
      if (seen.has(uri)) continue;
      seen.add(uri);
      sources.push({
        kind: 'web',
        title: String(chunk.web.title || uri),
        uri,
        snippets: []
      });
    }
  }
  return sources.slice(0, 8);
}

export async function assistantChat(req, env) {
  let body;
  try { body = await req.json(); } catch { fail('Invalid assistant request.', 400); }
  if (!body || typeof body !== 'object' || Array.isArray(body) || !Array.isArray(body.messages) || !body.messages.length) {
    fail('Send a message to the workshop assistant.', 400);
  }
  const history = body.messages.slice(-10).map(m => {
    if (!m || typeof m !== 'object' || Array.isArray(m)) fail('Invalid message format.', 400);
    const role = m.role === 'assistant' ? 'model' : 'user';
    const text = cleanText(m.text, 1200);
    if (!text) fail('Messages cannot be empty.', 400);
    return { role, parts: [{ text }] };
  });

  const lastUserText = history[history.length - 1]?.parts?.[0]?.text || '';
  const mode = detectAssistantMode(body.mode, lastUserText);
  const ai = getClient(env);
  const ctx = await workshopContext(env.DB);

  const baseSystem = `You are the friendly, knowledgeable Workshop Guide for DVD Furniture Workshop in Kampala, Uganda, led by master joiner David Shisha (+256 778 676 138, Airtel +256 752 984 210).
Help customers pick hardwood furniture (Mvule/Iroko, Ugandan Mahogany, Elgon Teak, White Oak), plan dimensions, care for oiled timber, arrange delivery across Uganda, and complete checkout.

Current Workshop Catalogue:
${ctx.catalogueLines}

Fulfilment & Payments in Uganda:
- ${ctx.deliveryText}
- Pickup: ${ctx.pickupText}
- Accepted Ugandan payments: MTN MoMo (+256 778 676 138), Airtel Money (+256 752 984 210), Visa/Mastercard, Bank Transfer, FlexiPay/Pesapal, and Cash.`;

  try {
    if (mode === 'maps') {
      const lat = Number(body.location?.latitude);
      const lng = Number(body.location?.longitude);
      const latLng = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
        ? { latitude: lat, longitude: lng }
        : { latitude: 0.3476, longitude: 32.5825 }; // Default Kampala, Uganda

      const response = await generateWithRetry(() => ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: history,
        config: {
          systemInstruction: `${baseSystem}\n\nProvide accurate Uganda neighborhood, route, distance, delivery planning, and nearby location guidance using Google Maps grounding. Keep prose concise and practical.`,
          tools: [{ googleMaps: {} }],
          toolConfig: {
            retrievalConfig: { latLng }
          }
        }
      }));
      const reply = (response.text ?? '').trim();
      if (!reply) fail('No response received from the workshop assistant.', 502);
      const sources = extractGroundingSources(response);
      return json({
        reply,
        mode: 'maps',
        sources,
        suggestedSpec: { hasDraft: false }
      });
    }

    if (mode === 'search') {
      const response = await generateWithRetry(() => ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: history,
        config: {
          systemInstruction: `${baseSystem}\n\nUse live Google Search grounding when answering questions about hardwood care, architectural interior trends, tropical climate timber seasoning, finishes, or industry practices. Cite practical takeaways concisely.`,
          tools: [{ googleSearch: {} }]
        }
      }));
      const reply = (response.text ?? '').trim();
      if (!reply) fail('No response received from the workshop assistant.', 502);
      const sources = extractGroundingSources(response);
      return json({
        reply,
        mode: 'search',
        sources,
        suggestedSpec: { hasDraft: false }
      });
    }

    const response = await generateWithRetry(() => ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: history,
      config: {
        systemInstruction: `${baseSystem}

Guidelines:
- Keep answers warm, concise, practical, and tailored to Uganda (dimensions in cm, prices in UGX).
- Never invent product prices that are not listed above; for custom or unpriced items give helpful sizing advice and invite them to submit a custom quote.
- When the customer describes a custom piece they want built, populate suggestedSpec.hasDraft = true with recommendedType ("table"|"wardrobe"|"door"|"shelving"), timber ("mvule"|"mahogany"|"teak"|"oak"), lengthCm, depthCm, heightCm, and a clean quoteDraft so they can apply it straight to the Studio & quote form.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING, description: 'Helpful, concise customer-facing response in plain prose.' },
            suggestedSpec: {
              type: Type.OBJECT,
              properties: {
                hasDraft: { type: Type.BOOLEAN },
                pieceName: { type: Type.STRING },
                recommendedType: { type: Type.STRING },
                timber: { type: Type.STRING },
                lengthCm: { type: Type.INTEGER },
                depthCm: { type: Type.INTEGER },
                heightCm: { type: Type.INTEGER },
                quoteDraft: { type: Type.STRING, description: 'Ready-to-paste description for the quote request form.' }
              },
              required: ['hasDraft']
            }
          },
          required: ['reply', 'suggestedSpec']
        }
      }
    }));
    const parsed = JSON.parse((response.text ?? '{}').trim());
    if (!parsed.reply) fail('No response received from the workshop assistant.', 502);
    return json({ ...parsed, mode: 'workshop', sources: [] });
  } catch (error) {
    throw mapGeminiError(error);
  }
}

export async function refineDesignBrief(req, env) {
  let body;
  try { body = await req.json(); } catch { fail('Invalid design request.', 400); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail('Invalid design request.', 400);
  const idea = cleanText(body.idea, 1200);
  const rawImg = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
  const rawMime = typeof body.imageMimeType === 'string' ? body.imageMimeType.trim() : '';
  if (!idea && !rawImg) fail('Describe what you want to build or upload a room photo/sketch so the AI planner can refine your brief.', 400);

  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
  const hasImage = Boolean(rawImg && allowedMimes.includes(rawMime) && rawImg.length <= 3600000);

  const ai = getClient(env);
  const currentType = cleanText(String(body.type || 'table'), 40);
  const currentTimber = cleanText(String(body.timber || 'mvule'), 40);
  const promptText = `Customer idea: "${idea || 'Analyze the attached room photo or sketch and propose a custom hardwood piece.'}"\nCurrent studio selection: type=${currentType}, timber=${currentTimber}, dimensions=${Number(body.len) || 220}x${Number(body.dep) || 100}x${Number(body.hei) || 76} cm.`;

  const contents = hasImage
    ? [{ text: promptText }, { inlineData: { data: rawImg, mimeType: rawMime } }]
    : promptText;

  try {
    const response = await generateWithRetry(() => ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        systemInstruction: `You are David Shisha's senior carpentry estimator and product designer at DVD Furniture Workshop in Uganda. Convert the customer's casual room/furniture idea (and optional attached room photo or hand sketch) into practical carpentry specifications AND a rich visual design concept.
Return:
- recommendedType: one of "table", "wardrobe", "door", "shelving"
- recommendedTimber: one of "mvule", "mahogany", "teak", "oak"
- lengthCm (60-420), depthCm (4-150), heightCm (45-300) rounded to realistic whole cm
- leadTimeWeeks: integer 2 to 10 realistic workshop build time in weeks
- estimatedPriceRangeUgx: realistic UGX estimate range string like "UGX 2,800,000 – 3,600,000"
- materialsList: array of 3-5 concise material & timber items (e.g. "Seasoned Mvule 45mm slab", "Brushed brass soft-close hinges")
- hardwareSummary: 1 concise phrase summarizing hardware & fittings
- joineryNotes: 1 concise sentence on joinery & construction
- finishSuggestion: 1 concise sentence on surface finish
- quoteDescription: clear, carpenter-ready multi-line summary ready for the quote form
- visualConcept: visual styling parameters describing how the bespoke piece looks:
  - title: concise 3-7 word bespoke piece title
  - style: one of "live_edge", "modern_minimal", "architectural_slatted", "classic_paneled", "heirloom_carved"
  - baseDesign: one of "trestle", "tapered_legs", "pedestal", "plinth", "flush_frame"
  - edgeProfile: one of "rounded_bullnose", "chamfered", "organic_live_edge", "square_crisp"
  - accentHardware: one of "brushed_brass", "matte_black", "concealed_timber", "carved_relief"
  - seatingOrBays: integer from 2 to 10 (seating capacity for tables, or structural bays/panels for wardrobes, doors, and shelving)
  - lightingMood: one of "warm_sunlit", "evening_gallery", "bright_studio"
  - visualSummary: 1 vivid sentence describing the visual silhouette, wood tone, and room presence.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            recommendedType: { type: Type.STRING },
            recommendedTimber: { type: Type.STRING },
            lengthCm: { type: Type.INTEGER },
            depthCm: { type: Type.INTEGER },
            heightCm: { type: Type.INTEGER },
            leadTimeWeeks: { type: Type.INTEGER },
            estimatedPriceRangeUgx: { type: Type.STRING },
            materialsList: { type: Type.ARRAY, items: { type: Type.STRING } },
            hardwareSummary: { type: Type.STRING },
            joineryNotes: { type: Type.STRING },
            finishSuggestion: { type: Type.STRING },
            quoteDescription: { type: Type.STRING },
            visualConcept: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                style: { type: Type.STRING },
                baseDesign: { type: Type.STRING },
                edgeProfile: { type: Type.STRING },
                accentHardware: { type: Type.STRING },
                seatingOrBays: { type: Type.INTEGER },
                lightingMood: { type: Type.STRING },
                visualSummary: { type: Type.STRING }
              },
              required: ['title', 'style', 'baseDesign', 'edgeProfile', 'accentHardware', 'seatingOrBays', 'lightingMood', 'visualSummary']
            }
          },
          required: ['recommendedType', 'recommendedTimber', 'lengthCm', 'depthCm', 'heightCm', 'leadTimeWeeks', 'estimatedPriceRangeUgx', 'materialsList', 'hardwareSummary', 'joineryNotes', 'finishSuggestion', 'quoteDescription', 'visualConcept']
        }
      }
    }));
    const parsed = JSON.parse((response.text ?? '{}').trim());
    return json(parsed);
  } catch (error) {
    throw mapGeminiError(error);
  }
}
