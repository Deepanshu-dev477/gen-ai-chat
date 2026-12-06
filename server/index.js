import express from "express";
import cors from "cors";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

process.loadEnvFile(); // loads .env

const app = express();

// CORS: set CORS_ORIGIN in .env to a comma-separated list of allowed origins
// (e.g. https://my-app.com). If unset, any localhost / 127.0.0.1 port is allowed for dev.
const allowedOrigins = process.env.CORS_ORIGIN?.split(",").map((o) => o.trim()).filter(Boolean);
app.use(
  cors({
    origin: allowedOrigins?.length
      ? allowedOrigins
      : /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
  })
);

app.use(express.json());

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.1-flash-lite";

app.get("/", (req, res) => {
  res.json({ status: "ok", usage: "POST /generate with { \"prompt\": \"...\" }" });
});

const generateSchema = z.object({
  prompt: z
    .string({
      error: (iss) => (iss.input === undefined ? "prompt is required" : "prompt must be a string"),
    })
    .trim()
    .min(1, "prompt cannot be empty")
    .max(5000, "prompt must be at most 5000 characters"),
});

app.post("/generate", async (req, res) => {
  const result = generateSchema.safeParse(req.body ?? {});
  if (!result.success) {
    return res.status(400).json({ errors: z.flattenError(result.error).fieldErrors });
  }
  const { prompt } = result.data;

  try {
    const stream = await ai.models.generateContentStream({
      model: MODEL,
      contents: prompt,
    });

    // Send each chunk to the client as soon as Gemini produces it
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    for await (const chunk of stream) {
      if (chunk.text) res.write(chunk.text);
    }
    res.end();
  } catch (err) {
    console.error(err);
    // If streaming already started we can't change the status code, just close
    if (res.headersSent) return res.end();

    let message = err.message;
    try {
      message = JSON.parse(err.message).error?.message?.trim() ?? message;
    } catch {}
    res.status(err.status || 500).json({ error: message });
  }
});

const chatSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "model"]),
        text: z.string().trim().min(1, "message text cannot be empty").max(5000),
      })
    )
    .min(1, "messages cannot be empty")
    .max(100, "too many messages")
    .refine((msgs) => msgs.at(-1)?.role === "user", "last message must be from the user"),
});

// Multi-turn chat: send the whole conversation, stream back the model's reply
app.post("/chat", async (req, res) => {
  const result = chatSchema.safeParse(req.body ?? {});
  if (!result.success) {
    return res.status(400).json({ errors: z.flattenError(result.error) });
  }

  const contents = result.data.messages.map((m) => ({
    role: m.role,
    parts: [{ text: m.text }],
  }));

  try {
    const stream = await ai.models.generateContentStream({ model: MODEL, contents });
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    for await (const chunk of stream) {
      if (chunk.text) res.write(chunk.text);
    }
    res.end();
  } catch (err) {
    console.error(err);
    if (res.headersSent) return res.end();
    let message = err.message;
    try {
      message = JSON.parse(err.message).error?.message?.trim() ?? message;
    } catch {}
    res.status(err.status || 500).json({ error: message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
