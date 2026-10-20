import { SUPPORTED_SPEC } from "./versions.js";

/** Boot check: every model the SDK hands us must speak the spec version this adapter was written for. */
export function verifyAiSdkSpec(model: { readonly specificationVersion: string; readonly provider: string; readonly modelId: string }): string | undefined {
  return model.specificationVersion === SUPPORTED_SPEC
    ? undefined
    : `${model.provider}/${model.modelId} speaks ${model.specificationVersion}, adapter supports ${SUPPORTED_SPEC}`;
}
