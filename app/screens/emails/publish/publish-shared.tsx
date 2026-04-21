"use client";

import { EmailViewCard } from "@/app/components/email/metadata-card";
import { RequireValues } from "@/app/components/variables/require-values";
import { Email } from "@/domain/schema";
import { Button, Flex } from "@mantine/core";
import { IconArrowRight } from "@tabler/icons-react";
import { ReactNode } from "react";
import { AuthStatus } from "./publish-auth-status";

export function PublishModeShell({
    requiredValues,
    children,
    showActiveCampaign = true,
}: {
    requiredValues: string[];
    children: ReactNode;
    showActiveCampaign?: boolean;
}) {
    return (
        <>
            <RequireValues requiredValues={requiredValues} />
            <EmailViewCard />
            <AuthStatus showAC={showActiveCampaign} />
            {children}
        </>
    );
}

export function PublishReturnToScheduleFooter({
    email,
    onReturn,
}: {
    email?: Email;
    onReturn: () => void;
}) {
    const isSentOrScheduled = email?.isSentOrScheduled ?? false;
    const hasSentReview = email?.hasSentReview ?? false;

    if (!isSentOrScheduled && !hasSentReview) {
        return null;
    }

    return (
        <Flex gap={10} direction="row" align="center" justify="end" w="100%" px="24" mt={6}>
            <Button
                variant={isSentOrScheduled ? "filled" : "outline"}
                color={isSentOrScheduled ? "green" : "blue"}
                h={40}
                rightSection={<IconArrowRight strokeWidth={2} />}
                onClick={onReturn}
            >
                Return to Schedule
            </Button>
        </Flex>
    );
}
