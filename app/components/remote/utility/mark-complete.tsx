import { EditorContext } from "@/domain/context";
import { markEmailDone, markEmailIncomplete } from "@/domain/email/email-actions";
import { markPostmarkScheduleEmailReady, markPostmarkScheduleEmailReviewing } from "@/domain/integrations/airtable/postmarkScheduleActions";
import { Button, Loader, ThemeIcon } from "@mantine/core";
import { IconRosetteDiscountCheckFilled, IconRosetteDiscountCheckOff } from "@tabler/icons-react";
import moment from "moment";
import { useContext, useMemo } from "react";
import { RemoteStep, StateContent } from "../step-template";

function isMomentInput(value: unknown): value is string | number | Date {
    return typeof value === "string" || typeof value === "number" || value instanceof Date;
}

function getCompletionLabel(sendDate?: unknown) {
    if (!isMomentInput(sendDate)) {
        return 'Sent';
    }

    const hoursUntilSend = moment(sendDate).diff(moment(), 'hours');
    return hoursUntilSend > 1 ? 'Scheduled' : 'Sent';
}

export function MarkComplete({ shouldAutoStart }: { shouldAutoStart: boolean }) {
    const [editorState, setEditorState] = useContext(EditorContext);

    const sendDate = editorState.email?.values?.resolveValue('Send Date', true);
    const sentOrScheduled = useMemo(() => getCompletionLabel(sendDate), [sendDate]);

    const stateContent: StateContent = {
        waiting: {
            icon: <ThemeIcon w={50} h={50} color="gray.2"><IconRosetteDiscountCheckFilled size={30} strokeWidth={2.5} /></ThemeIcon>,
            title: 'Confirm ' + sentOrScheduled,
            subtitle: 'Confirm email has been ' + sentOrScheduled.toLowerCase() + '.',
            rightContent: '',
        },
        ready: {
            icon: <ThemeIcon w={50} h={50} color="blue.5"><IconRosetteDiscountCheckFilled size={30} strokeWidth={2.5} /></ThemeIcon>,
            title: 'Confirm ' + sentOrScheduled,
            subtitle: 'Confirm email has been ' + sentOrScheduled.toLowerCase() + '.',
            rightContent: '',
        },
        manual: {
            icon: <ThemeIcon w={50} h={50} color="blue.5"><IconRosetteDiscountCheckFilled size={30} strokeWidth={2.5} /></ThemeIcon>,
            title: 'Confirm ' + sentOrScheduled,
            subtitle: 'Confirm email has been ' + sentOrScheduled.toLowerCase() + '.',
            rightContent: <Button variant="outline" color="blue.5" h={40} >Mark {sentOrScheduled}</Button>
        },
        pending: {
            icon: <ThemeIcon w={50} h={50} color="blue.5"><IconRosetteDiscountCheckFilled size={30} strokeWidth={2.5} /></ThemeIcon>,
            title: 'Confirm ' + sentOrScheduled,
            subtitle: 'Confirming email has been ' + sentOrScheduled.toLowerCase() + '.',
            rightContent: <Loader variant="bars" color="blue.5" size={30} />
        },
        failed: {
            icon: <ThemeIcon w={50} h={50} color="orange.6"><IconRosetteDiscountCheckOff size={30} strokeWidth={2.5} /></ThemeIcon>,
            title: 'Can\'t confirm if ' + sentOrScheduled,
            subtitle: 'Confirm email has been ' + sentOrScheduled.toLowerCase() + '.',
            rightContent: <Button variant="outline" color="blue.5" h={40} >Mark {sentOrScheduled}</Button>
        },
        succeeded: {
            icon: <ThemeIcon w={50} h={50} color="green.6"><IconRosetteDiscountCheckFilled size={30} strokeWidth={2.5} /></ThemeIcon>,
            title: 'Confirmed ' + sentOrScheduled,
            subtitle: 'Confirmed email has been ' + sentOrScheduled.toLowerCase() + '.',
            rightContent: null
        }
    };

    const isReady = () => {
        return editorState.email?.isReviewed !== undefined && editorState.email?.isReviewed === true;
    }

    const isDone = () => {
        return editorState.email?.isSentOrScheduled !== undefined
            && (
                editorState.email?.isSentOrScheduled === editorState.email?.templateId
                || editorState.email?.isSentOrScheduled === editorState.email?.campaignId
            );
    }

    const tryUndo = async (setMessage: (m: React.ReactNode) => void): Promise<boolean | void> => {
        if (editorState.email?.usesPostmarkTool) {
            const success = await markPostmarkScheduleEmailReviewing(editorState.email.uuid);
            if (!success) {
                setMessage('Failed to mark email as not ready in Postmark Tool. Please try again.');
            }
        }
        await markEmailIncomplete(editorState);

        setEditorState((prev) => ({
            ...prev,
            email: {
                ...prev.email,
                isSentOrScheduled: undefined,
            }
        }));

        return true;
    }

    const tryAction = async (setMessage: (m: React.ReactNode) => void): Promise<boolean | void> => {
        if (editorState.email?.usesPostmarkTool) {
            const success = await markPostmarkScheduleEmailReady(editorState.email.uuid);
            if (!success) {
                setMessage('Failed to mark email as ready in Postmark Tool. Please try again.');
            }
        }
        await markEmailDone(editorState);

        setEditorState((prev) => ({
            ...prev,
            email: {
                ...prev.email,
                isSentOrScheduled: editorState.email?.templateId,
            }
        }));

        return true;
    }

    return (
        <RemoteStep
            shouldAutoStart={shouldAutoStart}
            stateContent={stateContent}
            isReady={isReady}
            isDone={isDone}
            tryAction={tryAction}
            tryUndo={tryUndo}
            allowsUndo={true}
        />
    )
}
