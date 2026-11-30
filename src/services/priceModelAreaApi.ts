import { isAxiosError } from 'axios';
import axiosClient from '@/lib/axios-client';
import {
  ANSWER_UNAVAILABLE,
  MODEL_AREA_TIMEOUT_MS,
  normalizeAnswer,
  normalizeAreaDefaults,
  problemMessage,
  type AreaDefaults,
  type AreaForm,
  type Category,
  type PriceAnswer,
} from '@/lib/price-model-area';

/**
 * Both calls are public and run the trained model on the server (same as web).
 * They never reject: any failure, 404 (unknown ward) or malformed body is just `null`.
 */
export async function fetchAreaDefaults(
  wardId: string,
  category: Category
): Promise<AreaDefaults | null> {
  try {
    const response = await axiosClient.get('/api/v1/ai/price/area/defaults', {
      params: { wardId, category },
      timeout: MODEL_AREA_TIMEOUT_MS,
    });
    return normalizeAreaDefaults(response.data);
  } catch {
    return null;
  }
}

/** Either the model's answer or a message for the visitor (for example: the values are outside what the model has learned). */
export type AreaEstimateResult = { answer: PriceAnswer } | { message: string };

export async function fetchAreaEstimate(
  wardId: string,
  category: Category,
  form: AreaForm
): Promise<AreaEstimateResult> {
  try {
    const params = {
      wardId,
      category,
      areaM2: form.areaM2,
      furnishingStatus: form.furnishingStatus,
      bedroomCount: form.bedroomCount ?? undefined,
      bathroomCount: form.bathroomCount ?? undefined,
    };
    const response = await axiosClient.get('/api/v1/ai/price/area/estimate', {
      params,
      timeout: MODEL_AREA_TIMEOUT_MS,
    });
    const answer = normalizeAnswer(response.data);
    return answer ? { answer } : { message: ANSWER_UNAVAILABLE };
  } catch (error) {
    return {
      message:
        isAxiosError(error) && error.response?.status === 422
          ? problemMessage(error.response.data?.detail)
          : ANSWER_UNAVAILABLE,
    };
  }
}
