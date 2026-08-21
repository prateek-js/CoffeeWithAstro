import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

let geminiClient: GoogleGenAI | null = null;

function getGemini(): GoogleGenAI | null {
  if (!geminiClient && process.env.GEMINI_API_KEY) {
    geminiClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return geminiClient;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Health check API
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", service: "CoffeeWithAstro Engine" });
  });

  // AI Astrological Synthesis API
  app.post("/api/ai-reading", async (req, res) => {
    try {
      const { name, dob, tob, place, lagnaSign, moonSign, sunSign, activeMahadasha, matchedYogas } = req.body;

      const ai = getGemini();
      if (!ai) {
        // Fallback response if no key provided
        return res.json({
          analysis:
            `### Vedic Reading for ${name || 'Querent'}\n\n` +
            `**Lagna (Ascendant):** ${lagnaSign} | **Chandra Rashi:** ${moonSign} | **Surya Rashi:** ${sunSign}\n\n` +
            `**Current Planetary Dasha:** Operating in ${activeMahadasha} Mahadasha.\n\n` +
            `**Active Classical Yogas:**\n` +
            (matchedYogas && matchedYogas.length > 0
              ? matchedYogas.map((y: string) => `- ${y}`).join('\n')
              : `- Balanced chart without extreme afflicted yogas.`) +
            `\n\n**Astrological Advice:** Focus on cultivating the strengths of the ${lagnaSign} Lagna lord, maintaining ethical clarity during professional transactions, and observing mindful meditation.`,
        });
      }

      const prompt = `You are a master Vedic and Krishnamurti Paddhati (KP) astrologer. Provide an authentic, insightful, and structured astrological interpretation for the following birth chart data:
Name: ${name}
Date of Birth: ${dob}
Time of Birth: ${tob}
Place: ${place}
Ascendant (Lagna): ${lagnaSign}
Moon Sign (Chandra Rashi): ${moonSign}
Sun Sign (Surya Rashi): ${sunSign}
Current Vimshottari Mahadasha: ${activeMahadasha}
Active Detected Yogas & Combinations: ${JSON.stringify(matchedYogas || [])}

Format your response in crisp Markdown with:
1. Core Astrological Makeup (Lagna, Moon, Sun triad impact)
2. Life Domain Insights (Career & Wealth, Relationships, Health)
3. Current Operating Dasha Effects
4. Practical Remedial Measures & Auspicious Guidance (Upayas, Colors, Mantras)`;

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
      });

      res.json({ analysis: response.text });
    } catch (err: any) {
      console.error("Gemini API error:", err);
      res.status(500).json({ error: "Failed to generate reading", details: err?.message });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CoffeeWithAstro server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
