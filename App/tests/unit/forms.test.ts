import { describe, expect, it } from 'vitest';

import { signupFormSchema } from '@/utils/forms/auth';

const { phone, postal_code } = signupFormSchema.shape;

describe('sign-up phone number', () => {
    it.each(['514-555-1234', ' 514-555-1234 '])('accepts %j', (value) => {
        expect(phone.safeParse(value).success).toBe(true);
    });

    it.each(['5145551234', '514-555-12345', '514 555 1234', 'abc-def-ghij'])(
        'rejects %j',
        (value) => {
            expect(phone.safeParse(value).success).toBe(false);
        },
    );
});

describe('sign-up postal code', () => {
    it('accepts a Canadian postal code', () => {
        expect(postal_code.safeParse('H3G 1M8').success).toBe(true);
    });

    it.each(['H3G1M8', 'h3g 1m8', '123 456', 'H3G 1M'])('rejects %j', (value) => {
        expect(postal_code.safeParse(value).success).toBe(false);
    });
});
