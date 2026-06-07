export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { prompt } = req.body;
  if (!prompt) return res.status(400).json({ error: "prompt is required" });

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return res.status(500).json({ error: "OPENROUTER_API_KEY not configured in Vercel environment variables" });

  // 무료 모델 우선순위 목록 — 앞에서부터 시도, 실패 시 다음으로
  const FREE_MODELS = [
    "google/gemini-2.0-flash-exp:free",
    "deepseek/deepseek-chat-v3-0324:free",
    "meta-llama/llama-3.3-70b-instruct:free"
  ];

  let lastError = "";

  for (const model of FREE_MODELS) {
    try {
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`,
          "HTTP-Referer": "https://hs-classifier.vercel.app",
          "X-Title": "HS Code Classifier VN"
        },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: prompt }],
          temperature: 0.1,
          max_tokens: 1500
        })
      });

      const data = await response.json();

      // 모델 한도 초과 또는 오류 시 다음 모델로
      if (!response.ok) {
        lastError = data?.error?.message || `${model} 오류 (${response.status})`;
        continue;
      }

      const text = data?.choices?.[0]?.message?.content || "";
      if (!text) { lastError = `${model} 응답 비어있음`; continue; }

      return res.status(200).json({ text, model_used: model });

    } catch (err) {
      lastError = err.message;
      continue;
    }
  }

  // 모든 모델 실패
  return res.status(500).json({ error: `모든 무료 모델 실패: ${lastError}` });
}
