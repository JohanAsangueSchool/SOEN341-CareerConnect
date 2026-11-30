import { Button, HStack } from '@chakra-ui/react';
import Link from 'next/link';
import { FaFileLines, FaUser } from 'react-icons/fa6';

/** Links from an application card to the applicant's profile and the resume they submitted. */
export function ApplicantLinks({ applicationId }: { applicationId: string }) {
    const href = `/dashboard/applications/${applicationId}`;

    return (
        <HStack gap={2}>
            <Link href={href}>
                <Button variant='outline' size='sm'>
                    <FaUser />
                    View profile
                </Button>
            </Link>
            <Link href={`${href}#resume`}>
                <Button variant='outline' size='sm'>
                    <FaFileLines />
                    View resume
                </Button>
            </Link>
        </HStack>
    );
}
