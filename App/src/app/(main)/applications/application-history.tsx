'use client';

import {
    Badge,
    Button,
    Card,
    HStack,
    Heading,
    NativeSelect,
    Spinner,
    Stat,
    Text,
    VStack,
} from '@chakra-ui/react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { FaArrowRight } from 'react-icons/fa6';

import { ActivityChartCard } from '@/components/activity_chart_card';
import { StatusBreakdownCard } from '@/components/status_breakdown_card';
import { getUserApplications } from '@/lib/supabase/apis';
import { createClientSupabase } from '@/lib/supabase/client';
import { applicationStatusColorPalette } from '@/utils/applications';
import { ApplicationStatusEnumType, ApplicationStatusEnumValues } from '@/utils/enums';
import { validRequestStatus } from '@/utils/function';
import { dailyActivity, summarizeApplications } from '@/utils/home';

type Application = {
    id: string;
    job_id: string;
    status: ApplicationStatusEnumType;
    applied_at: string;
    jobs: {
        title: string;
        company: string;
        location: string;
        job_type: string;
    } | null;
};

/** The Worker's application history and analytics (US-20, US-21). */
export default function ApplicationHistory() {
    const [applications, setApplications] = useState<Application[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);

    const [statusFilter, setStatusFilter] = useState('');

    useEffect(() => {
        let ignore = false;

        async function loadApplications() {
            try {
                const { data, error, status } = await getUserApplications(createClientSupabase());

                if (ignore) return;
                if (!validRequestStatus(status) || error) throw new Error();

                setApplications((data ?? []) as unknown as Application[]);
            } catch {
                if (ignore) return;
                setLoadError(true);
            } finally {
                if (!ignore) setLoading(false);
            }
        }

        loadApplications();
        return () => {
            ignore = true;
        };
    }, []);

    const showApplications = statusFilter
        ? applications.filter((application) => application.status === statusFilter)
        : applications;

    return (
        <main className='m-8 flex w-full max-w-4xl flex-col gap-6 self-center'>
            <div>
                <Heading as='h1' textStyle='3xl'>
                    My Applications
                </Heading>
                <Text color='fg.muted'>Track the status of your applications here</Text>
            </div>

            {loading ? (
                <Spinner size='xl' className='self-center' />
            ) : loadError ? (
                <Text color='red.500'>Sorry, cannot load your applications.</Text>
            ) : (
                <>
                    <ApplicationAnalytics applications={applications} />

                    {applications.length === 0 ? (
                        <Card.Root>
                            <Card.Body gap={3} alignItems='start'>
                                <Heading as='h2' textStyle='lg'>
                                    No applications yet.
                                </Heading>
                                <Link href='/jobs'>
                                    <Button variant='outline' size='sm'>
                                        Browse jobs
                                        <FaArrowRight />
                                    </Button>
                                </Link>
                            </Card.Body>
                        </Card.Root>
                    ) : (
                        <>
                            <HStack justify='space-between' wrap='wrap'>
                                <Text fontWeight='medium'>
                                    Showing {showApplications.length} of {applications.length}{' '}
                                    applications
                                </Text>

                                <NativeSelect.Root width='3xs'>
                                    <NativeSelect.Field
                                        aria-label='Filter by status'
                                        value={statusFilter}
                                        onChange={(e) => setStatusFilter(e.target.value)}
                                    >
                                        <option value=''>All statuses</option>

                                        {ApplicationStatusEnumValues.map((value) => (
                                            <option key={value} value={value}>
                                                {value}
                                            </option>
                                        ))}
                                    </NativeSelect.Field>
                                    <NativeSelect.Indicator />
                                </NativeSelect.Root>
                            </HStack>

                            {showApplications.length === 0 ? (
                                <Text color='fg.muted'>No applications with this status</Text>
                            ) : (
                                <VStack gap={4} align='stretch'>
                                    {showApplications.map((application) => (
                                        <ApplicationCard
                                            key={application.id}
                                            application={application}
                                        />
                                    ))}
                                </VStack>
                            )}
                        </>
                    )}
                </>
            )}
        </main>
    );
}

function ApplicationAnalytics({ applications }: { applications: Application[] }) {
    const summary = summarizeApplications(applications);
    const activity = dailyActivity(applications);
    const lastMonth = activity.reduce((sum, day) => sum + day.count, 0);

    const stats = [
        { label: 'Total submitted', value: summary.total, help: `${lastMonth} in the past 30 days` },
        { label: 'Past 7 days', value: summary.lastWeek, help: 'Applications submitted' },
        {
            label: 'In progress',
            value: summary.inProgress,
            help: `${summary.interviews} at interview stage`,
        },
        {
            label: 'Response rate',
            value: summary.responseRate === null ? '—' : `${summary.responseRate}%`,
            help: `${summary.offers} ${summary.offers === 1 ? 'offer' : 'offers'}`,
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

            <StatusBreakdownCard
                title='Status breakdown'
                counts={summary.counts}
                total={summary.total}
            />

            <ActivityChartCard
                applications={applications}
                title='Application Activity'
                description='Applications submitted over the last 30 days'
            />
        </>
    );
}

function ApplicationCard({ application }: { application: Application }) {
    const job = application.jobs;

    return (
        <Card.Root>
            <Card.Body gap={3}>
                <Heading as='h2' textStyle='xl'>
                    {job?.title ?? 'Job posting unavailable'}
                </Heading>

                <Text fontWeight='medium'>{job?.company ?? 'Unknown company'}</Text>

                <Text color='fg.muted' fontSize='sm'>
                    {job ? `${job.location} · ${job.job_type}` : 'Job details unavailable'}
                </Text>

                <Text fontSize='sm'>
                    Applied on {new Date(application.applied_at).toLocaleDateString()}
                </Text>

                <div>
                    <Text fontSize='sm' mb={1} color='fg.muted'>
                        Application status
                    </Text>
                    <Badge
                        colorPalette={applicationStatusColorPalette[application.status] ?? 'gray'}
                    >
                        {application.status}
                    </Badge>
                </div>
            </Card.Body>

            <Card.Footer>
                <Link href={`/jobs/${application.job_id}`}>
                    <Button variant='outline' size='sm'>
                        View job
                        <FaArrowRight />
                    </Button>
                </Link>
            </Card.Footer>
        </Card.Root>
    );
}
