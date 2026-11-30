'use client';

import {
    Avatar,
    Badge,
    Button,
    Card,
    Link as ChakraLink,
    HStack,
    Heading,
    NativeSelect,
    Spinner,
    Text,
    VStack,
} from '@chakra-ui/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { use, useEffect, useState } from 'react';
import {
    FaCalendar,
    FaChevronLeft,
    FaEnvelope,
    FaLocationDot,
    FaPaperclip,
    FaPhone,
} from 'react-icons/fa6';

import { toaster } from '@/components/ui/toaster';
import { getRecruiterApplication } from '@/lib/supabase/apis';
import { createClientSupabase } from '@/lib/supabase/client';
import { resumeFileLinks } from '@/lib/supabase/storage';
import { applicationStatusColorPalette } from '@/utils/applications';
import { applicantName, formatMonthRange, safeWebUrl } from '@/utils/dashboard';
import { ApplicationStatusEnumType, ApplicationStatusEnumValues } from '@/utils/enums';
import {
    resumeEducationSchemaType,
    resumeExperienceSchemaType,
    resumeProjectSchemaType,
    resumeSkillSchemaType,
} from '@/utils/forms/resumes';
import { validRequestStatus } from '@/utils/function';

import { updateApplicationStatus } from '../../../applications/actions';

// Dates come back from the database as strings
type Dated<T> = Omit<T, 'startMonth' | 'endMonth'> & { startMonth: string; endMonth?: string };

type SubmittedResume = {
    id: string;
    title: string;
    summary: string;
    education: Dated<resumeEducationSchemaType>[] | null;
    experience: Dated<resumeExperienceSchemaType>[] | null;
    skills: resumeSkillSchemaType[] | null;
    projects: resumeProjectSchemaType[] | null;
    file_path: string | null;
    file_name: string | null;
    updated_at: string;
};

type ReviewedApplication = {
    id: string;
    job_id: string;
    resume_id: string | null;
    status: ApplicationStatusEnumType;
    applied_at: string;
    jobs: { title: string; company: string };
    applicant: {
        first_name: string;
        last_name: string;
        email: string;
        phone: string;
        postal_code: string;
        avatar_url: string | null;
    } | null;
    resume: SubmittedResume | null;
};

export default function ApplicationReviewPage({
    params,
}: PageProps<'/dashboard/applications/[id]'>) {
    const router = useRouter();
    const { id } = use(params);
    const [application, setApplication] = useState<ReviewedApplication>();
    const [fileLink, setFileLink] = useState<string>();

    useEffect(() => {
        let ignore = false;

        async function load() {
            const client = createClientSupabase();

            try {
                const { data, error, status } = await getRecruiterApplication(client, id);

                if (ignore) return;
                if (!validRequestStatus(status) || error || !data) throw new Error();

                const loaded = data as unknown as ReviewedApplication;
                setApplication(loaded);

                const path = loaded.resume?.file_path;
                if (path) {
                    const links = await resumeFileLinks(client, [path]);
                    if (!ignore) setFileLink(links[path]);
                }
            } catch {
                if (ignore) return;

                toaster.create({
                    title: 'Error',
                    description: 'Failed to load this application.',
                    type: 'error',
                    closable: true,
                });
                router.push('/dashboard');
            }
        }

        load();
        return () => {
            ignore = true;
        };
    }, [id, router]);

    // "View resume" links to #resume, which only exists once the page has loaded
    useEffect(() => {
        if (application && window.location.hash === '#resume') {
            document.getElementById('resume')?.scrollIntoView();
        }
    }, [application]);

    return (
        <main className='m-12 flex w-full max-w-3xl flex-col gap-6 self-center'>
            <Link href='/dashboard' className='self-start'>
                <Button variant='outline'>
                    <FaChevronLeft />
                    Back
                </Button>
            </Link>

            {!application ? (
                <Spinner size='xl' className='self-center' />
            ) : (
                <>
                    <ApplicantProfile
                        application={application}
                        onStatusChange={(status) => setApplication({ ...application, status })}
                    />
                    <ResumeSection application={application} fileLink={fileLink} />
                </>
            )}
        </main>
    );
}

function ApplicantProfile({
    application,
    onStatusChange,
}: {
    application: ReviewedApplication;
    onStatusChange: (status: ApplicationStatusEnumType) => void;
}) {
    const [updating, setUpdating] = useState(false);
    const applicant = application.applicant;
    const name = applicantName(applicant);

    async function handleStatusChange(newStatus: ApplicationStatusEnumType) {
        setUpdating(true);

        try {
            await updateApplicationStatus(application.id, newStatus);
            onStatusChange(newStatus);
            toaster.create({
                title: 'Status updated',
                description: `Application marked as ${newStatus}.`,
                type: 'success',
                closable: true,
            });
        } catch {
            toaster.create({
                title: 'Error',
                description: 'Failed to update application status.',
                type: 'error',
                closable: true,
            });
        } finally {
            setUpdating(false);
        }
    }

    return (
        <Card.Root>
            <Card.Header gap={2}>
                <HStack justify='space-between' align='start' gap={4}>
                    <HStack gap={3} minW={0}>
                        <Avatar.Root size='lg'>
                            <Avatar.Fallback name={name} />
                            {applicant?.avatar_url && <Avatar.Image src={applicant.avatar_url} />}
                        </Avatar.Root>
                        <Heading as='h1' textStyle='3xl' truncate>
                            {name}
                        </Heading>
                    </HStack>
                    <Badge
                        size='lg'
                        colorPalette={applicationStatusColorPalette[application.status] ?? 'gray'}
                    >
                        {application.status}
                    </Badge>
                </HStack>
                <Text textStyle='lg' fontWeight='medium' color='fg.muted'>
                    {application.jobs.title} · {application.jobs.company}
                </Text>
                <HStack gap={4} color='fg.muted' textStyle='sm' wrap='wrap'>
                    <HStack gap={1}>
                        <FaCalendar />
                        Applied on {new Date(application.applied_at).toLocaleDateString()}
                    </HStack>
                    {applicant?.email && (
                        <HStack gap={1}>
                            <FaEnvelope />
                            <ChakraLink href={`mailto:${applicant.email}`} colorPalette='blue'>
                                {applicant.email}
                            </ChakraLink>
                        </HStack>
                    )}
                    {applicant?.phone && (
                        <HStack gap={1}>
                            <FaPhone />
                            {applicant.phone}
                        </HStack>
                    )}
                    {applicant?.postal_code && (
                        <HStack gap={1}>
                            <FaLocationDot />
                            {applicant.postal_code}
                        </HStack>
                    )}
                </HStack>
            </Card.Header>
            <Card.Footer borderTopWidth='1px' marginTop={4} paddingTop={4}>
                <NativeSelect.Root size='sm' width='3xs' disabled={updating}>
                    <NativeSelect.Field
                        aria-label='Application status'
                        value={application.status}
                        onChange={(e) =>
                            handleStatusChange(e.target.value as ApplicationStatusEnumType)
                        }
                    >
                        {ApplicationStatusEnumValues.map((value) => (
                            <option key={value} value={value}>
                                {value}
                            </option>
                        ))}
                    </NativeSelect.Field>
                    <NativeSelect.Indicator />
                </NativeSelect.Root>
            </Card.Footer>
        </Card.Root>
    );
}

function ResumeSection({
    application,
    fileLink,
}: {
    application: ReviewedApplication;
    fileLink?: string;
}) {
    const resume = application.resume;

    return (
        <Card.Root id='resume' role='region' aria-label='Submitted resume'>
            <Card.Header>
                <Text textStyle='sm' color='fg.muted'>
                    Submitted resume
                </Text>
                {resume && (
                    <Heading as='h2' textStyle='2xl'>
                        {resume.title}
                    </Heading>
                )}
            </Card.Header>
            <Card.Body gap={6}>
                {!application.resume_id ? (
                    <Text color='fg.muted'>No resume was attached to this application.</Text>
                ) : !resume ? (
                    <Text color='fg.muted'>The submitted resume could not be loaded.</Text>
                ) : (
                    <>
                        {resume.file_name && (
                            <HStack gap={2} textStyle='sm' minW={0}>
                                <FaPaperclip className='shrink-0' />
                                <Text truncate title={resume.file_name}>
                                    {resume.file_name}
                                </Text>
                                {fileLink && (
                                    <ChakraLink
                                        href={fileLink}
                                        target='_blank'
                                        rel='noopener noreferrer'
                                        colorPalette='blue'
                                        className='shrink-0'
                                    >
                                        View file
                                    </ChakraLink>
                                )}
                            </HStack>
                        )}

                        <Text whiteSpace='pre-line'>{resume.summary || 'No summary.'}</Text>

                        <ResumeList
                            heading='Experience'
                            items={(resume.experience ?? []).map((item) => ({
                                title: `${item.position} · ${item.establishment}`,
                                dates: formatMonthRange(item.startMonth, item.endMonth),
                                description: item.description,
                            }))}
                        />
                        <ResumeList
                            heading='Education'
                            items={(resume.education ?? []).map((item) => ({
                                title: `${item.program} · ${item.establishment}`,
                                dates: formatMonthRange(item.startMonth, item.endMonth),
                                description: item.description,
                            }))}
                        />
                        <ResumeList
                            heading='Projects'
                            items={(resume.projects ?? []).map((item) => ({
                                title: item.title,
                                link: safeWebUrl(item.link) ?? undefined,
                                description: item.description,
                            }))}
                        />

                        <VStack gap={2} align='stretch'>
                            <Heading as='h3' textStyle='lg'>
                                Skills
                            </Heading>
                            {(resume.skills ?? []).length === 0 ? (
                                <Text textStyle='sm' color='fg.muted'>
                                    None listed.
                                </Text>
                            ) : (
                                <HStack gap={2} wrap='wrap' role='list' aria-label='Skills'>
                                    {resume.skills!.map((skill) => (
                                        <Badge
                                            key={skill.name}
                                            role='listitem'
                                            variant='subtle'
                                            title={skill.description || undefined}
                                        >
                                            {skill.name}
                                        </Badge>
                                    ))}
                                </HStack>
                            )}
                        </VStack>
                    </>
                )}
            </Card.Body>
        </Card.Root>
    );
}

type ResumeListItem = { title: string; dates?: string; link?: string; description: string };

function ResumeList({ heading, items }: { heading: string; items: ResumeListItem[] }) {
    return (
        <VStack gap={3} align='stretch'>
            <Heading as='h3' textStyle='lg'>
                {heading}
            </Heading>
            {items.length === 0 ? (
                <Text textStyle='sm' color='fg.muted'>
                    None listed.
                </Text>
            ) : (
                items.map((item, index) => (
                    <VStack key={index} gap={1} align='stretch'>
                        <HStack justify='space-between' align='start' gap={4}>
                            <Text fontWeight='medium'>{item.title}</Text>
                            {item.dates && (
                                <Text textStyle='sm' color='fg.muted' flexShrink={0}>
                                    {item.dates}
                                </Text>
                            )}
                        </HStack>
                        {item.link && (
                            <ChakraLink
                                href={item.link}
                                target='_blank'
                                rel='noopener noreferrer'
                                colorPalette='blue'
                                textStyle='sm'
                            >
                                {item.link}
                            </ChakraLink>
                        )}
                        {item.description && (
                            <Text textStyle='sm' whiteSpace='pre-line'>
                                {item.description}
                            </Text>
                        )}
                    </VStack>
                ))
            )}
        </VStack>
    );
}
