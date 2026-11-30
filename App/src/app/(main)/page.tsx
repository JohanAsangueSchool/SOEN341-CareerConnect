'use client';

import {
    Badge,
    Box,
    Button,
    Card,
    HStack,
    Heading,
    Spinner,
    Stat,
    Text,
    VStack,
} from '@chakra-ui/react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
    FaArrowRight,
    FaBookmark,
    FaBriefcase,
    FaCalendar,
    FaClipboardCheck,
    FaFile,
} from 'react-icons/fa6';

import { toaster } from '@/components/ui/toaster';
import { useUserProfile } from '@/contexts/user_profile';
import { getSavedJobs, getUserApplications, getUserResumes } from '@/lib/supabase/apis';
import { createClientSupabase } from '@/lib/supabase/client';
import { applicationStatusColorPalette } from '@/utils/applications';
import { ApplicationStatusEnumType } from '@/utils/enums';
import { validRequestStatus } from '@/utils/function';
import {
    daysUntil,
    greeting,
    statusBreakdown,
    summarizeApplications,
    upcomingDeadlines,
} from '@/utils/home';
import { formatDeadline, today } from '@/utils/jobs';

type HomeApplication = {
    id: string;
    job_id: string;
    status: ApplicationStatusEnumType;
    applied_at: string;
    jobs: { title: string; company: string } | null;
};

type HomeSavedJob = {
    job_id: string;
    jobs: {
        title: string;
        company: string;
        status: string;
        application_deadline: string | null;
    } | null;
};

type HomeResume = { id: string; status: string };

export default function HomePage() {
    const userProfile = useUserProfile();

    return userProfile?.account_type === 'Worker' ? <WorkerHome /> : <main></main>;
}

function WorkerHome() {
    const userProfile = useUserProfile();
    const [applications, setApplications] = useState<HomeApplication[]>();
    const [savedJobs, setSavedJobs] = useState<HomeSavedJob[]>();
    const [resumes, setResumes] = useState<HomeResume[]>();

    useEffect(() => {
        let ignore = false;

        async function load() {
            const client = createClientSupabase();

            try {
                const [applicationsResult, savedJobsResult, resumesResult] = await Promise.all([
                    getUserApplications(client),
                    getSavedJobs(client),
                    getUserResumes(client),
                ]);

                if (ignore) return;
                if (
                    [applicationsResult, savedJobsResult, resumesResult].some(
                        (result) => !validRequestStatus(result.status) || result.error,
                    )
                ) {
                    throw new Error();
                }

                setApplications((applicationsResult.data ?? []) as unknown as HomeApplication[]);
                setSavedJobs((savedJobsResult.data ?? []) as unknown as HomeSavedJob[]);
                setResumes(resumesResult.data ?? []);
            } catch {
                if (ignore) return;

                setApplications([]);
                setSavedJobs([]);
                setResumes([]);
                toaster.create({
                    title: 'Error',
                    description: 'Failed to load your summary.',
                    type: 'error',
                    closable: true,
                });
            }
        }

        load();
        return () => {
            ignore = true;
        };
    }, []);

    const loaded = applications && savedJobs && resumes;

    return (
        <main className='m-8 flex w-full max-w-4xl flex-col gap-6 self-center'>
            <div>
                <Heading as='h1' textStyle='3xl'>
                    {greeting()}, {userProfile?.first_name}!
                </Heading>
                <Text color='fg.muted'>Here is a summary of your job search.</Text>
            </div>

            {!loaded ? (
                <Spinner size='xl' className='self-center' />
            ) : (
                <WorkerSummary
                    applications={applications}
                    savedJobs={savedJobs}
                    resumes={resumes}
                />
            )}
        </main>
    );
}

function WorkerSummary({
    applications,
    savedJobs,
    resumes,
}: {
    applications: HomeApplication[];
    savedJobs: HomeSavedJob[];
    resumes: HomeResume[];
}) {
    const summary = summarizeApplications(applications);
    const activeResumes = resumes.filter((resume) => resume.status === 'Active').length;

    const stats = [
        {
            label: 'Applications',
            value: summary.total,
            help: `${summary.lastWeek} in the past 7 days`,
        },
        {
            label: 'In progress',
            value: summary.inProgress,
            help: `${summary.interviews} at interview stage`,
        },
        {
            label: 'Offers',
            value: summary.offers,
            help:
                summary.responseRate === null
                    ? 'No responses yet'
                    : `${summary.responseRate}% response rate`,
        },
        {
            label: 'Saved jobs',
            value: savedJobs.length,
            help: `${activeResumes} active ${activeResumes === 1 ? 'resume' : 'resumes'}`,
        },
    ];

    return (
        <>
            <div className='grid grid-cols-2 gap-4 sm:grid-cols-4'>
                {stats.map((stat) => (
                    <Card.Root key={stat.label} size='sm'>
                        <Card.Body>
                            <Stat.Root>
                                <Stat.Label>{stat.label}</Stat.Label>
                                <Stat.ValueText>{stat.value}</Stat.ValueText>
                                <Stat.HelpText>{stat.help}</Stat.HelpText>
                            </Stat.Root>
                        </Card.Body>
                    </Card.Root>
                ))}
            </div>

            <StatusBreakdownCard counts={summary.counts} total={summary.total} />

            <div className='grid gap-4 md:grid-cols-2'>
                <RecentApplicationsCard applications={applications.slice(0, 3)} />
                <DeadlinesCard savedJobs={savedJobs} />
            </div>

            {resumes.length === 0 && (
                <Card.Root size='sm' variant='subtle'>
                    <Card.Body>
                        <HStack justify='space-between' wrap='wrap' gap={3}>
                            <Text>Create a resume so you can start applying to jobs.</Text>
                            <Link href='/resumes/edit'>
                                <Button size='sm'>
                                    <FaFile />
                                    Create resume
                                </Button>
                            </Link>
                        </HStack>
                    </Card.Body>
                </Card.Root>
            )}
        </>
    );
}

function StatusBreakdownCard({ counts, total }: { counts: Record<string, number>; total: number }) {
    const breakdown = statusBreakdown(counts);

    return (
        <Card.Root size='sm'>
            <Card.Header>
                <Heading as='h2' textStyle='lg'>
                    Application pipeline
                </Heading>
                <Text color='fg.muted' textStyle='sm'>
                    Where your {total} {total === 1 ? 'application stands' : 'applications stand'}
                </Text>
            </Card.Header>
            <Card.Body gap={3}>
                {total === 0 ? (
                    <Text color='fg.muted' textStyle='sm'>
                        Applications you submit will be tracked here.
                    </Text>
                ) : (
                    <>
                        <HStack
                            gap='2px'
                            height='3'
                            rounded='full'
                            overflow='hidden'
                            role='img'
                            aria-label={breakdown
                                .map(({ status, count }) => `${count} ${status}`)
                                .join(', ')}
                        >
                            {breakdown.map(({ status, count, percent }) => (
                                <Box
                                    key={status}
                                    height='full'
                                    width={`${percent}%`}
                                    bg={`${applicationStatusColorPalette[status] ?? 'gray'}.solid`}
                                    title={`${status}: ${count} (${Math.round(percent)}%)`}
                                />
                            ))}
                        </HStack>
                        <HStack gap={4} wrap='wrap' textStyle='sm'>
                            {breakdown.map(({ status, count }) => (
                                <HStack key={status} gap={2}>
                                    <Box
                                        boxSize='2.5'
                                        rounded='full'
                                        bg={`${applicationStatusColorPalette[status] ?? 'gray'}.solid`}
                                    />
                                    <Text>
                                        {status}{' '}
                                        <Text as='span' color='fg.muted'>
                                            {count}
                                        </Text>
                                    </Text>
                                </HStack>
                            ))}
                        </HStack>
                    </>
                )}
            </Card.Body>
        </Card.Root>
    );
}

function RecentApplicationsCard({ applications }: { applications: HomeApplication[] }) {
    return (
        <Card.Root size='sm'>
            <Card.Header>
                <Heading as='h2' textStyle='lg'>
                    Recent applications
                </Heading>
            </Card.Header>
            <Card.Body>
                {applications.length === 0 ? (
                    <Text color='fg.muted' textStyle='sm'>
                        You have not applied to any jobs yet.
                    </Text>
                ) : (
                    <VStack gap={3} align='stretch'>
                        {applications.map((application) => (
                            <HStack key={application.id} justify='space-between' gap={3}>
                                <Box minWidth={0}>
                                    <Link href={`/jobs/${application.job_id}`}>
                                        <Text fontWeight='medium' lineClamp={1}>
                                            {application.jobs?.title ?? 'Unknown job'}
                                        </Text>
                                    </Link>
                                    <Text textStyle='xs' color='fg.muted' lineClamp={1}>
                                        {application.jobs?.company} · Applied{' '}
                                        {new Date(application.applied_at).toLocaleDateString()}
                                    </Text>
                                </Box>
                                <Badge
                                    flexShrink={0}
                                    colorPalette={
                                        applicationStatusColorPalette[application.status] ?? 'gray'
                                    }
                                >
                                    {application.status}
                                </Badge>
                            </HStack>
                        ))}
                    </VStack>
                )}
            </Card.Body>
            <Card.Footer>
                <Link href={applications.length === 0 ? '/jobs' : '/applications'}>
                    <Button variant='outline' size='sm'>
                        {applications.length === 0 ? <FaBriefcase /> : <FaClipboardCheck />}
                        {applications.length === 0 ? 'Browse jobs' : 'All applications'}
                        <FaArrowRight />
                    </Button>
                </Link>
            </Card.Footer>
        </Card.Root>
    );
}

function DeadlinesCard({ savedJobs }: { savedJobs: HomeSavedJob[] }) {
    const todayDate = today();
    const upcoming = upcomingDeadlines(savedJobs, todayDate);

    return (
        <Card.Root size='sm'>
            <Card.Header>
                <Heading as='h2' textStyle='lg'>
                    Upcoming deadlines
                </Heading>
            </Card.Header>
            <Card.Body>
                {upcoming.length === 0 ? (
                    <Text color='fg.muted' textStyle='sm'>
                        None of your saved jobs close soon.
                    </Text>
                ) : (
                    <VStack gap={3} align='stretch'>
                        {upcoming.map((saved) => {
                            const deadline = saved.jobs!.application_deadline!;
                            const days = daysUntil(deadline, todayDate);

                            return (
                                <HStack key={saved.job_id} justify='space-between' gap={3}>
                                    <Box minWidth={0}>
                                        <Link href={`/jobs/${saved.job_id}`}>
                                            <Text fontWeight='medium' lineClamp={1}>
                                                {saved.jobs!.title}
                                            </Text>
                                        </Link>
                                        <Text textStyle='xs' color='fg.muted' lineClamp={1}>
                                            {saved.jobs!.company}
                                        </Text>
                                    </Box>
                                    <HStack gap={1} flexShrink={0} textStyle='sm' color='fg.muted'>
                                        <FaCalendar />
                                        {days === 0
                                            ? 'Today'
                                            : days === 1
                                              ? 'Tomorrow'
                                              : formatDeadline(deadline)}
                                    </HStack>
                                </HStack>
                            );
                        })}
                    </VStack>
                )}
            </Card.Body>
            <Card.Footer>
                <Link href='/saved-jobs'>
                    <Button variant='outline' size='sm'>
                        <FaBookmark />
                        Saved jobs
                        <FaArrowRight />
                    </Button>
                </Link>
            </Card.Footer>
        </Card.Root>
    );
}
