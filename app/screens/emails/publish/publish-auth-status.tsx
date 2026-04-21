"use client";

import { RemoteStatus } from "@/app/components/remote/step-template";
import { GlobalSettingsContext, MessageContext } from "@/domain/context";
import { Flex, Image } from "@mantine/core";
import type { ChangeEvent } from "react";
import { useContext } from "react";
import { usePublishAuthStatuses } from "./use-publish-auth-status";

export function AuthStatus({ className, showAC = true }: { className?: string, showAC?: boolean }) {
    const [, setGlobalSettings] = useContext(GlobalSettingsContext);
    const showMessage = useContext(MessageContext);
    const { activeCampaign: acStatus, googleDrive: gdStatus } = usePublishAuthStatuses(showAC);

    const handleACClick = () => {
        showMessage("Active Campaign Login", {
            onChange: (e: ChangeEvent<HTMLInputElement>) => {
                setGlobalSettings((prev) => ({ ...prev, activeCampaignToken: e.target.value.trim() }));
            }
        });
    };

    const handleGDClick = () => {
        showMessage("Google Drive Login", {});
    };

    return (
        <Flex align="center" className={"h-2 w-full relative "}>
            <Flex align="center" justify="end" className={"h-12 w-full absolute " + className} gap={10} left={0} right={0} top={-16}>
                {showAC ? (
                    <RemoteStatus
                        name="Active Campaign"
                        icon={<Flex className="" w={16} h={16} mr={-2} ml={-4}><Image src="./interface/activecampaign.png" alt="Active Campaign" h={15} w={15} /></Flex>}
                        onClick={handleACClick}
                        status={acStatus}
                    />
                ) : null}

                <RemoteStatus
                    name="Google Drive"
                    icon={<Flex w={16} h={16} mr={-2} ml={-4}><Image className=" relative" src="./interface/drive.png" alt="Google Drive" h={10} w={10} top={3} left={3} /></Flex>}
                    onClick={handleGDClick}
                    status={gdStatus}
                />
            </Flex>
        </Flex>
    );
}
