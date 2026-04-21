export const APP_FLOW_STEPS = ["select", "review", "fill", "publish"] as const;

export type AppFlowStep = (typeof APP_FLOW_STEPS)[number];

export function getAppFlowStep(step: number): AppFlowStep | undefined {
    if (step === 4) {
        return "publish";
    }

    return APP_FLOW_STEPS[step];
}
