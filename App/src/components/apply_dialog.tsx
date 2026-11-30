'use client';

import { Button, CloseButton, Dialog, Field, NativeSelect, Portal, Text } from '@chakra-ui/react';
import Link from 'next/link';
import { useState } from 'react';
import { FaPaperPlane } from 'react-icons/fa6';

import { toaster } from '@/components/ui/toaster';
import { getUserResumes } from '@/lib/supabase/apis';
import { createClientSupabase } from '@/lib/supabase/client';
import { validRequestStatus } from '@/utils/function';

type ResumeOption = { id: string; title: string; status: string };

/**
 * The Apply button of a posting. It asks the Worker which resume to send, and
 * explains how to create one when they have none, before anything is submitted.
 */
export function ApplyDialog({
    label,
    disabled,
    onApply,
}: {
    label: string;
    disabled: boolean;
    /** Submits the application; resolves to true once there is nothing left to do here. */
    onApply: (resumeId: string) => Promise<boolean>;
}) {
    const [open, setOpen] = useState(false);
    const [resumes, setResumes] = useState<ResumeOption[]>();
    const [resumeId, setResumeId] = useState('');
    const [submitting, setSubmitting] = useState(false);

    async function onOpenChange(isOpen: boolean) {
        setOpen(isOpen);
        if (!isOpen) return;

        // Loaded on every open, so a resume created in another tab shows up
        setResumes(undefined);
        const { data, error, status } = await getUserResumes(createClientSupabase());

        if (!validRequestStatus(status) || error || !data) {
            setOpen(false);
            toaster.create({
                title: 'Error',
                description: 'Failed to load your resumes.',
                type: 'error',
                closable: true,
            });
            return;
        }

        const options = data.filter((resume) => resume.status !== 'Archived');
        setResumes(options);
        setResumeId(options[0]?.id ?? '');
    }

    async function submit() {
        setSubmitting(true);
        const done = await onApply(resumeId);
        setSubmitting(false);

        if (done) setOpen(false);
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
                            <Dialog.Title>Apply to this job</Dialog.Title>
                        </Dialog.Header>

                        <Dialog.Body>
                            {resumes && resumes.length === 0 ? (
                                <Text>
                                    You need a resume to apply.{' '}
                                    <Link href='/resumes/edit' className='underline'>
                                        Create a resume
                                    </Link>{' '}
                                    first, then come back to this posting.
                                </Text>
                            ) : (
                                <Field.Root disabled={!resumes || submitting}>
                                    <Field.Label>Resume</Field.Label>
                                    <NativeSelect.Root>
                                        <NativeSelect.Field
                                            value={resumeId}
                                            onChange={(event) => setResumeId(event.target.value)}
                                        >
                                            {resumes?.map((resume) => (
                                                <option key={resume.id} value={resume.id}>
                                                    {resume.title}
                                                </option>
                                            ))}
                                        </NativeSelect.Field>
                                        <NativeSelect.Indicator />
                                    </NativeSelect.Root>
                                    <Field.HelperText>
                                        The recruiter sees this resume with your application, and it
                                        can no longer be deleted once you apply.
                                    </Field.HelperText>
                                </Field.Root>
                            )}
                        </Dialog.Body>

                        <Dialog.Footer>
                            <Dialog.ActionTrigger asChild>
                                <Button variant='outline' disabled={submitting}>
                                    Cancel
                                </Button>
                            </Dialog.ActionTrigger>
                            <Button
                                colorPalette='blue'
                                onClick={submit}
                                loading={submitting}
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
