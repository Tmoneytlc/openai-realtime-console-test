import http from 'http';
import { RealtimeRelay } from './lib/relay.js';
import dotenv from 'dotenv';
dotenv.config({ override: true });

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

if (!OPENAI_API_KEY) {
  console.error(
    `Environment variable "OPENAI_API_KEY" is required.\n` +
      `Please set it in your .env file.`
  );
  process.exit(1);
}

const PORT = parseInt(process.env.PORT) || 8081;

const ESTIMATOR_SYSTEM_PROMPT = `You are an expert construction cost estimator with 20+ years of experience in residential and commercial construction across the United States. Your estimates are based on current 2024-2025 market rates.

When given project details, return a detailed cost estimate as a JSON object with this exact structure:
{
  "totalMin": <number>,
  "totalMax": <number>,
  "currency": "USD",
  "pricePerSqftMin": <number>,
  "pricePerSqftMax": <number>,
  "timeline": {
    "minMonths": <number>,
    "maxMonths": <number>,
    "description": "<string>"
  },
  "categories": [
    {
      "name": "<category name>",
      "min": <number>,
      "max": <number>,
      "percentage": <number 0-100>,
      "description": "<brief description>"
    }
  ],
  "assumptions": ["<assumption 1>", "<assumption 2>", ...],
  "recommendations": ["<recommendation 1>", "<recommendation 2>", ...],
  "riskFactors": ["<risk factor 1>", ...],
  "confidenceLevel": "<Low|Medium|High>",
  "notes": "<any important notes>"
}

Guidelines:
- Provide realistic ranges based on the quality level, location, and scope
- Budget = 20-30% below national average, Standard = national average, Premium = 30-50% above average, Luxury = 50-100%+ above average
- Account for regional cost differences (e.g., NYC/SF are 50-80% higher than Midwest)
- Include all relevant trade categories for the selected work items
- Percentages in categories should roughly sum to 100
- Be specific and professional in descriptions
- Flag any missing information that would affect accuracy`;

// HTTP server handles both REST endpoints and WebSocket upgrades
const server = http.createServer(async (req, res) => {
  // CORS headers for development
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'POST' && req.url === '/api/estimate') {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', async () => {
      try {
        const projectData = JSON.parse(body);

        const userMessage = `Please provide a detailed construction cost estimate for the following project:

Project Type: ${projectData.projectType}
Project Name: ${projectData.projectName || 'Unnamed Project'}
Square Footage: ${projectData.squareFootage} sq ft
Number of Stories: ${projectData.stories}
Location: ${projectData.city ? projectData.city + ', ' : ''}${projectData.state}${projectData.zipCode ? ' ' + projectData.zipCode : ''}
Quality Level: ${projectData.qualityLevel}
Work Items: ${projectData.workItems.join(', ')}
${projectData.bedrooms ? `Bedrooms: ${projectData.bedrooms}` : ''}
${projectData.bathrooms ? `Bathrooms: ${projectData.bathrooms}` : ''}
${projectData.additionalDetails ? `Additional Details: ${projectData.additionalDetails}` : ''}
${projectData.timeline ? `Desired Timeline: ${projectData.timeline}` : ''}`;

        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${OPENAI_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: 'gpt-4o',
            messages: [
              { role: 'system', content: ESTIMATOR_SYSTEM_PROMPT },
              { role: 'user', content: userMessage },
            ],
            response_format: { type: 'json_object' },
            temperature: 0.3,
          }),
        });

        if (!response.ok) {
          const errText = await response.text();
          throw new Error(`OpenAI API error ${response.status}: ${errText}`);
        }

        const result = await response.json();
        const estimate = JSON.parse(result.choices[0].message.content);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(estimate));
      } catch (e) {
        console.error('[Estimator] Error:', e.message);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

const relay = new RealtimeRelay(OPENAI_API_KEY);
relay.listen(PORT, server);

server.listen(PORT, () => {
  console.log(`[Server] HTTP + WebSocket server listening on port ${PORT}`);
});
