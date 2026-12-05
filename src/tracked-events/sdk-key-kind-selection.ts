export const SDK_KEY_KIND_SELECTIONS = ["client", "server", "both"] as const;

export type SdkKeyKindSelection = (typeof SDK_KEY_KIND_SELECTIONS)[number];

export const DEFAULT_SDK_KEY_KIND_SELECTION: SdkKeyKindSelection = "both";
