import { Button } from '@chakra-ui/react';
import Link from 'next/link';
import { FaUser } from 'react-icons/fa6';

/** Links from an application card to the applicant's full profile (US-09). */
export function ApplicantLinks({ applicationId }: { applicationId: string }) {
    return (
        <Link href={`/dashboard/applications/${applicationId}`}>
            <Button variant='outline' size='sm'>
                <FaUser />
                View profile
            </Button>
        </Link>
    );
}
