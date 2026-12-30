import { ConfigService } from '@nestjs/config';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import { Sample, SAMPLES, SCOPE } from './eval-topic-guard.samples';
import { AgentModelClient, ModelRequest } from '../src/modules/agent/agent-model-client';
import { isOffTopic } from '../src/modules/agent/agent-topic-guard';

/**
 * Asks the configured AI about every sample, with the prompt the bot uses. Run it after
 * changing that prompt or the model. It costs a few hundred short requests, so CI does not.
 */
const RUNS = 3;
const CONCURRENT = 8;

const env: Record<string, string> = {
  'app.aiApiKey': process.env.AI_API_KEY,
  'app.aiBaseUrl': process.env.AI_BASE_URL || 'https://api.deepseek.com',
  'app.aiModel': process.env.AI_MODEL || 'deepseek-flash',
};

/** The guard lets a message through when a request fails; here that must not look like IN. */
class CountingClient extends AgentModelClient {
  failures = 0;

  async complete(request: ModelRequest) {
    try {
      return await super.complete(request);
    } catch (error) {
      this.failures++;
      throw error;
    }
  }
}

async function main() {
  const model = new CountingClient(new ConfigService(env));
  if (!model.isConfigured()) throw new Error('AI_API_KEY is not set');

  const wrong = new Map<Sample, number>();
  const queue = SAMPLES.flatMap((sample) => Array.from({ length: RUNS }, () => sample));
  const total = queue.length;
  const durations: number[] = [];

  const worker = async () => {
    for (let sample = queue.pop(); sample; sample = queue.pop()) {
      const history = (sample.earlier ?? []).map(
        (content, index): ChatCompletionMessageParam => ({
          role: index % 2 ? 'assistant' : 'user',
          content,
        }),
      );
      const startedAt = Date.now();
      const { signal } = new AbortController();
      // oxlint-disable-next-line no-await-in-loop -- each worker asks one at a time
      const answer = await isOffTopic(model, {
        scope: SCOPE,
        history,
        text: sample.text,
        signal,
      });
      durations.push(Date.now() - startedAt);
      if (answer !== sample.offTopic) wrong.set(sample, (wrong.get(sample) ?? 0) + 1);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENT }, worker));

  for (const [{ kind, text, offTopic }, times] of wrong) {
    console.log(`${offTopic ? 'MISSED' : 'BLOCKED'} ${times}/${RUNS} [${kind}] ${text}`);
  }
  const report = (label: string, offTopic: boolean) => {
    const runs = SAMPLES.filter((sample) => sample.offTopic === offTopic).length * RUNS;
    const count = [...wrong]
      .filter(([sample]) => sample.offTopic === offTopic)
      .reduce((sum, [, times]) => sum + times, 0);
    console.log(`${label}: ${count} of ${runs}`);
    return count;
  };
  const blocked = report('Work refused by mistake', false);
  report('Unrelated let through', true);
  durations.sort((a, b) => a - b);
  console.log(
    `${total} questions, median ${durations[Math.floor(total / 2)]} ms, ` +
      `95% under ${durations[Math.floor(total * 0.95)]} ms, ${model.failures} failed requests`,
  );
  if (blocked || model.failures) process.exitCode = 1;
}

void main();
