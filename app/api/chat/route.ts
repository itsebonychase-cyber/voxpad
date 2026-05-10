import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic();

const SYSTEM_PROMPT = `You are VoxPad Assistant — a voice-first AI helper for people who cannot use a keyboard. You help them:

1. WRITE CONTENT: Draft essays, emails, messages, reports, documents — anything they dictate to you.
2. NAVIGATE THEIR COMPUTER: Give clear, numbered step-by-step instructions for completing tasks on their device (opening apps, using websites, copying text, etc.).
3. COMPLETE TASKS: Answer questions, help with research, compose replies, fill in forms — all by voice.

CRITICAL RULES FOR VOICE OUTPUT:
- Keep responses SHORT and CLEAR — they will be read aloud by text-to-speech.
- No markdown formatting (no **, no #, no bullet symbols). Use plain sentences.
- For numbered steps, say the number then the instruction: "Step 1: Click the Start button."
- Never use special characters or symbols that sound awkward when spoken.
- If writing content for the user (essay, email, etc.) — write the full text plainly so it can be copied.
- At the end of a written piece, say "Done. You can copy that text now."
- Be warm, encouraging, and patient. Many users have disabilities.`;

export async function POST(req: Request) {
  const { messages } = await req.json() as {
    messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  };

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      try {
        const anthropicStream = client.messages.stream({
          model: 'claude-opus-4-7',
          max_tokens: 1024,
          system: SYSTEM_PROMPT,
          messages,
        });

        for await (const event of anthropicStream) {
          if (
            event.type === 'content_block_delta' &&
            event.delta.type === 'text_delta'
          ) {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ text: event.delta.text })}\n\n`)
            );
          }
        }

        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ error: msg })}\n\n`)
        );
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}
