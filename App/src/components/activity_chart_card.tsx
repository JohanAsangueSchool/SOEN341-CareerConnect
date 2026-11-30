'use client';

import { Box, Card, Heading, Text } from '@chakra-ui/react';
import {
    CartesianGrid,
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';

import { dailyActivity } from '@/utils/home';

/** Applications per day over the last 30 days, as a line chart (US-21). */
export function ActivityChartCard({
    applications,
    title,
    description,
}: {
    applications: { applied_at: string }[];
    title: string;
    description: string;
}) {
    const activity = dailyActivity(applications);

    return (
        <Card.Root>
            <Card.Header>
                <Heading as='h2' size='md'>
                    {title}
                </Heading>

                <Text color='fg.muted' textStyle='sm'>
                    {description}
                </Text>
            </Card.Header>

            <Card.Body>
                <Box width='100%' height='260px'>
                    <ResponsiveContainer width='100%' height='100%'>
                        <LineChart data={activity}>
                            <CartesianGrid strokeDasharray='3 3' />

                            <XAxis dataKey='date' tick={{ fontSize: 12 }} interval={4} />

                            <YAxis allowDecimals={false} />

                            <Tooltip />

                            <Line
                                type='monotone'
                                dataKey='count'
                                name='Applications'
                                stroke='#3182CE'
                                strokeWidth={2}
                                dot={true}
                                activeDot={{ r: 6 }}
                            />
                        </LineChart>
                    </ResponsiveContainer>
                </Box>
            </Card.Body>
        </Card.Root>
    );
}
