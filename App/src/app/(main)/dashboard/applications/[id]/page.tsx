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
} from '@chakra-ui/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { use, useEffect, useState } from 'react';
import {
    FaCalendar,
    FaChevronLeft,
    FaEnvelope,
    FaFileLines,
    FaLocationDot,
    FaPhone,
} from 'react-icons/fa6';

import { toaster } from '@/components/ui/toaster';
import { getRecruiterApplication } from '@/lib/supabase/apis';
import { createClientSupabase } from '@/lib/supabase/client';
import { applicationStatusColorPalette } from '@/utils/applications';
import { applicantName } from '@/utils/dashboard';
import { ApplicationStatusEnumType, ApplicationStatusEnumValues } from '@/utils/enums';
import { validRequestStatus } from '@/utils/function';

import { updateApplicationStatus } from '../../../applications/actions';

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
};

export default function ApplicationReviewPage({
    params,
}: PageProps<'/dashboard/applications/[id]'>) {
    const router = useRouter();
    const { id } = use(params);
    const [application, setApplication] = useState<ReviewedApplication>();

    useEffect(() => {
        let ignore = false;

        async function load() {
            const client = createClientSupabase();

            try {
                const { data, error, status } = await getRecruiterApplication(client, id);

                if (ignore) return;
                if (!validRequestStatus(status) || error || !data) throw new Error();

                setApplication(data as unknown as ReviewedApplication);
            } catch {
                if (ignore) return;

                toaster.create({
                    title: 'Error',
                    description: 'Failed to load this application.',
                    type: 'error',
                    closable: true,
                });
                router.push('/');
            }
        }

        load();
        return () => {
            ignore = true;
        };
    }, [id, router]);

    return (
        <main className='m-12 flex w-full max-w-3xl flex-col gap-6 self-center'>
            {/* The Recruiter dashboard is the home page */}
            <Link href='/' className='self-start'>
                <Button variant='outline'>
                    <FaChevronLeft />
                    Back
                </Button>
            </Link>

            {!application ? (
                <Spinner size='xl' className='self-center' />
            ) : (
                <ApplicantProfile
                    application={application}
                    onStatusChange={(status) => setApplication({ ...application, status })}
                />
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
            <Card.Footer
                borderTopWidth='1px'
                marginTop={4}
                paddingTop={4}
                justifyContent='space-between'
                gap={2}
                flexWrap='wrap'
            >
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
                {application.resume_id ? (
                    <Link href={`/applications/${application.id}/resume`}>
                        <Button variant='outline' size='sm'>
                            <FaFileLines />
                            View resume
                        </Button>
                    </Link>
                ) : (
                    // Applications from before resumes were required have none
                    <Text textStyle='xs' color='fg.muted'>
                        No resume attached
                    </Text>
                )}
            </Card.Footer>
        </Card.Root>
    );
}
