"use client";

import { EmailMenuWrapper } from "./components/email/save-list";
import { AppFlowStepComponents, HomeScreen } from "./home-screen";
import { TemplateFill } from "./screens/emails/fill/fill-html";
import { EmailPublisher } from "./screens/emails/publish/publish";
import { ValueReview } from "./screens/emails/review/value-review";
import { EmailSchedule } from "./screens/emails/select/selector-schedule";

const stepComponents: AppFlowStepComponents = {
  select: EmailSchedule,
  review: ValueReview,
  fill: TemplateFill,
  publish: EmailPublisher,
};

export default function Home() {
    return <HomeScreen MenuWrapper={EmailMenuWrapper} stepComponents={stepComponents} />;
}
