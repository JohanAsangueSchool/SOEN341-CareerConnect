'use client';

import {
    Avatar,
    Badge,
    Button,
    Card,
    EmptyState,
    HStack,
    Heading,
    Spinner,
    Stack,
    Text,
} from '@chakra-ui/react';
import Link from 'next/link';
import { use, useEffect, useState } from 'react';
import {
    FaArrowUpRightFromSquare,
    FaChevronLeft,
    FaEnvelope,
    FaLocationDot,
    FaPhone,
    FaUserSlash,
} from 'react-icons/fa6';

import { getCandidateDetail } from '@/lib/supabase/apis';
import { createClientSupabase } from '@/lib/supabase/client';
import { resumeFileLinks } from '@/lib/supabase/storage';

type Entry = Record<string, string | undefined>;

type Profile = {
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    postal_code: string;
    avatar_url: string | null;
    city: string | null;
    field: string | null;
    bio: string | null;
};

type Resume = {
    id: string;
    title: string;
    summary: string | null;
    education: Entry[];
    experience: Entry[];
    skills: Entry[];
    projects: Entry[];
    file_path: string | null;
    file_name: string | null;
    updated_at: string;
};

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

export default function CandidateDetailPage({ params }: {params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const [data, setData] = useState<{ profile: Profile; resumes: Resume[] } | null>();
    const [fileLinks, setFileLinks] = useState<Record<string, string>>({});

    useEffect(() => {
        let ignore = false;

        async function load() {
            const client = createClientSupabase();
            const { profile, resumes, error } = await getCandidateDetail(client, id);
            if (ignore) return;

            if (!profile || error) {
                setData(null);
                return;
            }
            setData({ profile: profile as Profile, resumes: resumes as Resume[] });
            const paths = (resumes as Resume[]).flatMap((resume) =>
                resume.file_path ? [resume.file_path] : [],
            );
            const links = await resumeFileLinks(client, paths);
            if (!ignore) setFileLinks(links);
        }

        load();
        return () => {
            ignore = true;
        };
    }, [id]);

    return (
        <main className='m-12 flex w-full max-w-3xl flex-col gap-6 self-center'>
            <Link href='/candidates' className='self-start'>
                <Button variant='outline'>
                    <FaChevronLeft />
                    Back to candidates
                </Button>
            </Link>

            {data === undefined ? (
                <Spinner size='xl' className='self-center' />
            ) : data === null ? (
                <EmptyState.Root>
                    <EmptyState.Content>
                        <EmptyState.Indicator>
                            <FaUserSlash />
                        </EmptyState.Indicator>
                        <EmptyState.Title>Candidate not found</EmptyState.Title>
                    </EmptyState.Content>
                </EmptyState.Root>
            ) : (
                <>
                    <ProfileCard profile={data.profile} />
                    <Heading as='h2' textStyle='xl'>
                        Resumes
                    </Heading>
                    {data.resumes.length === 0 ? (
                        <Text color='fg.muted'>This candidate has no resumes yet.</Text>
                    ) : (
                        data.resumes.map((resume) => (
                            <ResumeCard
                                key={resume.id}
                                resume={resume}
                                fileLink={
                                    resume.file_path ? fileLinks[resume.file_path] : undefined
                                }
                            />
                        ))
                    )}
                </>
            )}
        </main>
    );
}

function ProfileCard({ profile }: { profile: Profile }) {
    const fullName = `${profile.first_name} ${profile.last_name}`;
    const location = [profile.city, profile.postal_code].filter(Boolean).join(', ');

    return (
        <Card.Root>
            <Card.Header gap={4}>
                <HStack gap={4}>
                    <Avatar.Root size='xl'>
                        <Avatar.Fallback name={fullName} />
                        {profile.avatar_url && <Avatar.Image src={profile.avatar_url} />}
                    </Avatar.Root>
                    <Stack gap={1}>
                        <Heading as='h1' textStyle='3xl'>
                            {fullName}
                        </Heading>
                        {profile.field && <Badge alignSelf='start'>{profile.field}</Badge>}
                    </Stack>
                </HStack>
                <HStack gap={4} color='fg.muted' textStyle='sm' wrap='wrap'>
                    <HStack gap={1}>
                        <FaEnvelope />
                        <a href={`mailto:${profile.email}`} className='underline'>
                            {profile.email}
                        </a>
                    </HStack>
                    {profile.phone && (
                        <HStack gap={1}>
                            <FaPhone />
                            {profile.phone}
                        </HStack>
                    )}
                    {location && (
                        <HStack gap={1}>
                            <FaLocationDot />
                            {location}
                        </HStack>
                    )}
                </HStack>
            </Card.Header>
            {profile.bio && (
                <Card.Body>
                    <Text whiteSpace='pre-line'>{profile.bio}</Text>
                </Card.Body>
            )}
        </Card.Root>
    );
}

function ResumeCard({ resume, fileLink }: { resume: Resume; fileLink?: string }) {
    return (
        <Card.Root>
            <Card.Header gap={2}>
                <HStack justify='space-between' align='start' wrap='wrap'>
                    <Heading as='h3' textStyle='lg'>
                        {resume.title}
                    </Heading>
                    {resume.file_path &&
                        (fileLink ? (
                            <a href={fileLink} target='_blank' rel='noopener noreferrer'>
                                <Button variant='outline' size='sm'>
                                    <FaArrowUpRightFromSquare />
                                    Open file{resume.file_name ? ` (${resume.file_name})` : ''}
                                </Button>
                            </a>
                        ) : (
                            <Text textStyle='xs' color='fg.muted'>
                                The file is available once this candidate applies to your job.
                            </Text>
                        ))}
                </HStack>
                <Text textStyle='xs' color='fg.muted'>
                    Updated {new Date(resume.updated_at).toLocaleDateString()}
                </Text>
            </Card.Header>
            <Card.Body gap={6}>
                {resume.summary && (
                    <Section title='Summary'>
                        <Text whiteSpace='pre-line'>{resume.summary}</Text>
                    </Section>
                )}
                <EntrySection
                    title='Experience'
                    entries={resume.experience}
                    heading={(e) => `${e.position} · ${e.establishment}`}
                />
                <EntrySection
                    title='Education'
                    entries={resume.education}
                    heading={(e) => `${e.program} · ${e.establishment}`}
                />
                <EntrySection
                    title='Skills'
                    entries={resume.skills}
                    heading={(e) => e.name ?? ''}
                />
                <EntrySection
                    title='Projects'
                    entries={resume.projects}
                    heading={(e) => e.title ?? ''}
                    link={(e) => e.link}
                />
            </Card.Body>
        </Card.Root>
    );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <Stack gap={2} as='section'>
            <Heading as='h4' textStyle='md'>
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
