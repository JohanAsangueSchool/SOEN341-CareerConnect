'use client';

import {
    Button,
    CloseButton,
    Dialog,
    Field,
    NativeSelect,
    Portal,
    Spinner,
    Text,
} from '@chakra-ui/react';
import Link from 'next/link';
import { useState } from 'react';
import { FaPaperPlane } from 'react-icons/fa6';

import { getUserResumes } from '@/lib/supabase/apis';
import { createClientSupabase } from '@/lib/supabase/client';

type ResumeOption = { id: string; title: string };

/**
 * US-05: the Worker picks which of their resumes to send before applying.
 * `onApply` submits the application and resolves to true when it went through,
 * which closes the dialog.
 */
export function ApplyDialog({
    jobTitle,
    label,
    disabled,
    applying,
    onApply,
}: {
    jobTitle: string;
    label: string;
    disabled: boolean;
    applying: boolean;
    onApply: (resumeId: string) => Promise<boolean>;
}) {
    const [open, setOpen] = useState(false);
    const [resumes, setResumes] = useState<ResumeOption[]>();
    const [resumeId, setResumeId] = useState('');

    async function onOpenChange(isOpen: boolean) {
        setOpen(isOpen);
        if (!isOpen || resumes) return;

        const { data } = await getUserResumes(createClientSupabase());
        const options = (data ?? []).filter((resume) => resume.status !== 'Archived');
        setResumes(options);
        setResumeId(options[0]?.id ?? '');
    }

    async function submit() {
        if (await onApply(resumeId)) setOpen(false);
    }

    return (
        <Dialog.Root open={open} onOpenChange={(e) => onOpenChange(e.open)}>
            <Dialog.Trigger asChild>
                <Button colorPalette='blue' disabled={disabled}>
                    {label}
                </Button>
            </Dialog.Trigger>

            <Portal>
                <Dialog.Backdrop />
                <Dialog.Positioner>
                    <Dialog.Content>
                        <Dialog.Header>
                            <Dialog.Title>Apply to {jobTitle}</Dialog.Title>
                        </Dialog.Header>

                        <Dialog.Body className='flex flex-col gap-4'>
                            {!resumes ? (
                                <Spinner className='self-center' />
                            ) : resumes.length === 0 ? (
                                <Text>
                                    You need a resume to apply.{' '}
                                    <Link href='/resumes/edit' className='underline'>
                                        Create a resume
                                    </Link>{' '}
                                    first, then come back to this posting.
                                </Text>
                            ) : (
                                <Field.Root disabled={applying}>
                                    <Field.Label>Resume</Field.Label>
                                    <NativeSelect.Root>
                                        <NativeSelect.Field
                                            value={resumeId}
                                            onChange={(event) => setResumeId(event.target.value)}
                                        >
                                            {resumes.map((resume) => (
                                                <option key={resume.id} value={resume.id}>
                                                    {resume.title}
                                                </option>
                                            ))}
                                        </NativeSelect.Field>
                                        <NativeSelect.Indicator />
                                    </NativeSelect.Root>
                                    <Field.HelperText>
                                        The recruiter sees this resume with your application. It
                                        can&apos;t be changed or deleted after you apply.
                                    </Field.HelperText>
                                </Field.Root>
                            )}
                        </Dialog.Body>

                        <Dialog.Footer>
                            <Dialog.ActionTrigger asChild>
                                <Button variant='outline' disabled={applying}>
                                    Cancel
                                </Button>
                            </Dialog.ActionTrigger>
                            <Button
                                colorPalette='blue'
                                onClick={submit}
                                loading={applying}
                                loadingText='Submitting…'
                                disabled={!resumeId}
                            >
                                <FaPaperPlane />
                                Submit application
                            </Button>
                        </Dialog.Footer>

                        <Dialog.CloseTrigger asChild>
                            <CloseButton size='sm' />
                        </Dialog.CloseTrigger>
                    </Dialog.Content>
                </Dialog.Positioner>
            </Portal>
        </Dialog.Root>
    );
}
