'use client';

import { Button, Card, EmptyState, HStack, Heading, Spinner, Stack, Text } from '@chakra-ui/react';
import { useRouter } from 'next/navigation';
import { use, useEffect, useState } from 'react';
import {
    FaArrowUpRightFromSquare,
    FaChevronLeft,
    FaEnvelope,
    FaFileCircleXmark,
    FaPhone,
} from 'react-icons/fa6';

import { toaster } from '@/components/ui/toaster';
import { getApplicationResume } from '@/lib/supabase/apis';
import { createClientSupabase } from '@/lib/supabase/client';
import { RESUME_FILE_BUCKET } from '@/lib/supabase/storage';

type Entry = Record<string, string | undefined>;

type SubmittedResume = {
    id: string;
    applied_at: string;
    jobs: { title: string; company: string };
    applicant: { first_name: string; last_name: string; email: string; phone: string } | null;
    resume: {
        title: string;
        summary: string | null;
        education: Entry[];
        experience: Entry[];
        skills: Entry[];
        projects: Entry[];
        file_path: string | null;
        file_name: string | null;
    };
};

/** "Jan 2024", or "" for a missing or invalid date. */
function month(value: string | undefined) {
    const date = value ? new Date(value) : null;
    return date && !Number.isNaN(date.getTime())
        ? date.toLocaleDateString('en-CA', { month: 'short', year: 'numeric', timeZone: 'UTC' })
        : '';
}

function period(entry: Entry) {
    const start = month(entry.startMonth);
    return start ? `${start} – ${month(entry.endMonth) || 'present'}` : '';
}

/** US-05 / AC-08.4: the resume a Worker sent with an application, read-only. */
export default function ApplicationResumePage({ params }: PageProps<'/applications/[id]/resume'>) {
    const { id } = use(params);
    const router = useRouter();
    // undefined while loading, null when the resume can't be shown
    const [data, setData] = useState<SubmittedResume | null>();
    const [opening, setOpening] = useState(false);

    useEffect(() => {
        let ignore = false;

        async function load() {
            const { data } = await getApplicationResume(createClientSupabase(), id);
            if (!ignore) setData((data as unknown as SubmittedResume) ?? null);
        }

        load();
        return () => {
            ignore = true;
        };
    }, [id]);

    async function openFile(path: string) {
        setOpening(true);
        // Short-lived link: the file bucket is private
        const { data: signed, error } = await createClientSupabase()
            .storage.from(RESUME_FILE_BUCKET)
            .createSignedUrl(path, 60);
        setOpening(false);

        if (error || !signed) {
            toaster.create({
                title: 'Error',
                description: 'Could not open the resume file.',
                type: 'error',
                closable: true,
            });
            return;
        }
        window.open(signed.signedUrl, '_blank', 'noopener');
    }

    return (
        <main className='m-12 flex w-full max-w-3xl flex-col gap-6 self-center'>
            <Button variant='outline' className='self-start' onClick={() => router.back()}>
                <FaChevronLeft />
                Back
            </Button>

            {data === undefined ? (
                <Spinner size='xl' className='self-center' />
            ) : data === null ? (
                <EmptyState.Root>
                    <EmptyState.Content>
                        <EmptyState.Indicator>
                            <FaFileCircleXmark />
                        </EmptyState.Indicator>
                        <EmptyState.Title>Resume not available</EmptyState.Title>
                        <EmptyState.Description>
                            This application has no resume, or you don&apos;t have access to it.
                        </EmptyState.Description>
                    </EmptyState.Content>
                </EmptyState.Root>
            ) : (
                <Card.Root>
                    <Card.Header gap={2}>
                        <Text textStyle='sm' color='fg.muted'>
                            Submitted for {data.jobs.title} · {data.jobs.company} on{' '}
                            {new Date(data.applied_at).toLocaleDateString()}
                        </Text>
                        <Heading as='h1' textStyle='3xl'>
                            {data.applicant
                                ? `${data.applicant.first_name} ${data.applicant.last_name}`
                                : 'Applicant'}
                        </Heading>
                        <Text textStyle='lg' fontWeight='medium'>
                            {data.resume.title}
                        </Text>
                        <HStack gap={4} color='fg.muted' textStyle='sm' wrap='wrap'>
                            {data.applicant?.email && (
                                <HStack gap={1}>
                                    <FaEnvelope />
                                    {data.applicant.email}
                                </HStack>
                            )}
                            {data.applicant?.phone && (
                                <HStack gap={1}>
                                    <FaPhone />
                                    {data.applicant.phone}
                                </HStack>
                            )}
                        </HStack>
                        {data.resume.file_path && (
                            <Button
                                variant='outline'
                                size='sm'
                                className='self-start'
                                loading={opening}
                                onClick={() => openFile(data.resume.file_path!)}
                            >
                                <FaArrowUpRightFromSquare />
                                Open file
                                {data.resume.file_name ? ` (${data.resume.file_name})` : ''}
                            </Button>
                        )}
                    </Card.Header>

                    <Card.Body gap={6} borderTopWidth='1px' marginTop={4} paddingTop={6}>
                        {data.resume.summary && (
                            <Section title='Summary'>
                                <Text whiteSpace='pre-line'>{data.resume.summary}</Text>
                            </Section>
                        )}
                        <EntrySection
                            title='Experience'
                            entries={data.resume.experience}
                            heading={(e) => `${e.position} · ${e.establishment}`}
                        />
                        <EntrySection
                            title='Education'
                            entries={data.resume.education}
                            heading={(e) => `${e.program} · ${e.establishment}`}
                        />
                        <EntrySection
                            title='Skills'
                            entries={data.resume.skills}
                            heading={(e) => e.name ?? ''}
                        />
                        <EntrySection
                            title='Projects'
                            entries={data.resume.projects}
                            heading={(e) => e.title ?? ''}
                            link={(e) => e.link}
                        />
                    </Card.Body>
                </Card.Root>
            )}
        </main>
    );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <Stack gap={2} as='section'>
            <Heading as='h2' textStyle='xl'>
                {title}
            </Heading>
            {children}
        </Stack>
    );
}

function EntrySection({
    title,
    entries,
    heading,
    link,
}: {
    title: string;
    entries: Entry[];
    heading: (entry: Entry) => string;
    link?: (entry: Entry) => string | undefined;
}) {
    if (!entries?.length) return null;

    return (
        <Section title={title}>
            <Stack gap={3}>
                {entries.map((entry, index) => {
                    const when = period(entry);
                    // Written by the applicant: only plain web links are clickable
                    const raw = link?.(entry);
                    const href = raw && /^https?:\/\//i.test(raw) ? raw : undefined;
                    return (
                        <Stack key={index} gap={0}>
                            <Text fontWeight='medium'>{heading(entry)}</Text>
                            {when && (
                                <Text textStyle='xs' color='fg.muted'>
                                    {when}
                                </Text>
                            )}
                            {href && (
                                <a
                                    href={href}
                                    target='_blank'
                                    rel='noopener noreferrer'
                                    className='text-sm underline'
                                >
                                    {href}
                                </a>
                            )}
                            {entry.description && (
                                <Text textStyle='sm' whiteSpace='pre-line'>
                                    {entry.description}
                                </Text>
                            )}
                        </Stack>
                    );
                })}
            </Stack>
        </Section>
    );
}
