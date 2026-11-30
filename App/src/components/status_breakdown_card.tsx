'use client';

import { Box, Card, HStack, Heading, Text } from '@chakra-ui/react';

import { applicationStatusColorPalette } from '@/utils/applications';
import { statusBreakdown } from '@/utils/home';

/** A stacked bar of how many applications are in each status, with a legend (US-20). */
export function StatusBreakdownCard({
    counts,
    total,
    title = 'Application pipeline',
    description,
    emptyText = 'Applications you submit will be tracked here.',
}: {
    counts: Record<string, number>;
    total: number;
    title?: string;
    description?: string;
    emptyText?: string;
}) {
    const breakdown = statusBreakdown(counts);

    return (
        <Card.Root size='sm'>
            <Card.Header>
                <Heading as='h2' textStyle='lg'>
                    {title}
                </Heading>
                <Text color='fg.muted' textStyle='sm'>
                    {description ??
                        `Where your ${total} ${total === 1 ? 'application stands' : 'applications stand'}`}
                </Text>
            </Card.Header>
            <Card.Body gap={3}>
                {total === 0 ? (
                    <Text color='fg.muted' textStyle='sm'>
                        {emptyText}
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
                            {breakdown.map(({ status, count, percent }) => (
                                <HStack key={status} gap={2}>
                                    <Box
                                        boxSize='2.5'
                                        rounded='full'
                                        bg={`${applicationStatusColorPalette[status] ?? 'gray'}.solid`}
                                    />
                                    <Text>
                                        {status}{' '}
                                        <Text as='span' color='fg.muted'>
                                            {count} ({Math.round(percent)}%)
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
