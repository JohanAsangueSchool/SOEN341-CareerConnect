import { describe, expect, it } from 'vitest';

import {
    AVATAR_BUCKET,
    AVATAR_MAX_BYTES,
    AVATAR_TYPES,
    RESUME_FILE_BUCKET,
    RESUME_FILE_MAX_BYTES,
    RESUME_FILE_TYPES,
    checkFile,
    deleteResume,
    removeAvatar,
    replaceResumeFile,
    resumeFileLinks,
    uploadAvatar,
    uploadResumeFile,
} from '@/lib/supabase/storage';

import { mockSupabase } from './supabase_mock';

const PDF = 'application/pdf';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function file(name: string, type: string, size = 1024) {
    return new File([new Uint8Array(size)], name, { type });
}

/** The object path given to the first storage upload. */
function uploadedPath(bucket: ReturnType<typeof mockSupabase>['bucket']) {
    return (bucket.upload.mock.calls[0] as unknown[])[0] as string;
}

describe('checkFile', () => {
    it('accepts a resume file of an allowed type under the size limit', () => {
        for (const type of RESUME_FILE_TYPES) {
            expect(() =>
                checkFile(file('cv', type), RESUME_FILE_TYPES, RESUME_FILE_MAX_BYTES, 'resumes'),
            ).not.toThrow();
        }
    });

    it('accepts a file exactly at the size limit', () => {
        const atLimit = file('cv.pdf', PDF, RESUME_FILE_MAX_BYTES);
        expect(() =>
            checkFile(atLimit, RESUME_FILE_TYPES, RESUME_FILE_MAX_BYTES, 'resumes'),
        ).not.toThrow();
    });

    it('refuses a file type that is not allowed and names the kind of file', () => {
        expect(() =>
            checkFile(
                file('cv.png', 'image/png'),
                RESUME_FILE_TYPES,
                RESUME_FILE_MAX_BYTES,
                'resume files',
            ),
        ).toThrow('This file type is not allowed for resume files.');
    });

    it('refuses a file one byte over the limit and gives the limit in MB', () => {
        const tooLarge = file('cv.pdf', PDF, RESUME_FILE_MAX_BYTES + 1);
        expect(() =>
            checkFile(tooLarge, RESUME_FILE_TYPES, RESUME_FILE_MAX_BYTES, 'resume files'),
        ).toThrow('The file is too large; resume files must be under 5 MB.');
    });

    it('checks the type before the size', () => {
        const wrongAndLarge = file('a.gif', 'image/gif', RESUME_FILE_MAX_BYTES * 2);
        expect(() =>
            checkFile(wrongAndLarge, RESUME_FILE_TYPES, RESUME_FILE_MAX_BYTES, 'resume files'),
        ).toThrow(/file type is not allowed/);
    });

    it('allows pictures as avatars but not PDFs', () => {
        expect(() =>
            checkFile(file('me.webp', 'image/webp'), AVATAR_TYPES, AVATAR_MAX_BYTES, 'a picture'),
        ).not.toThrow();
        expect(() =>
            checkFile(file('me.pdf', PDF), AVATAR_TYPES, AVATAR_MAX_BYTES, 'a picture'),
        ).toThrow('This file type is not allowed for a picture.');
    });
});

describe('uploadResumeFile', () => {
    it('stores the file in the user folder, keeping its extension, and creates a resume named after it', async () => {
        const { client, bucket, raw, callsOn } = mockSupabase({ userId: 'worker-7' });

        await uploadResumeFile(client, file('Jane Doe CV.PDF', PDF));

        expect(raw.storage.from).toHaveBeenCalledWith(RESUME_FILE_BUCKET);
        const path = uploadedPath(bucket);
        expect(path).toMatch(/^worker-7\/[0-9a-f-]{36}\.pdf$/);
        expect(bucket.upload).toHaveBeenCalledWith(path, expect.any(File), { contentType: PDF });
        expect(callsOn('resumes')).toEqual([
            [
                'insert',
                {
                    user_id: 'worker-7',
                    title: 'Jane Doe CV',
                    file_path: path,
                    file_name: 'Jane Doe CV.PDF',
                },
            ],
        ]);
        expect(bucket.remove).not.toHaveBeenCalled();
    });

    it('gives a file with no name a default title', async () => {
        const { client, callsOn } = mockSupabase();

        await uploadResumeFile(client, file('.docx', DOCX));

        expect(callsOn('resumes')[0][1]).toMatchObject({ title: 'Uploaded resume' });
    });

    it('keeps a file name with no extension as is', async () => {
        const { client, bucket } = mockSupabase({ userId: 'u' });

        await uploadResumeFile(client, file('resume', PDF));

        expect(uploadedPath(bucket)).toMatch(/^u\/[0-9a-f-]{36}$/);
    });

    it('refuses a bad file before touching storage', async () => {
        const { client, bucket, raw } = mockSupabase();

        await expect(
            uploadResumeFile(client, file('virus.exe', 'application/x-msdownload')),
        ).rejects.toThrow(/not allowed/);
        expect(raw.auth.getClaims).not.toHaveBeenCalled();
        expect(bucket.upload).not.toHaveBeenCalled();
    });

    it('requires a signed-in user', async () => {
        const { client, bucket } = mockSupabase({ userId: null });

        await expect(uploadResumeFile(client, file('cv.pdf', PDF))).rejects.toThrow(
            'You must be logged in.',
        );
        expect(bucket.upload).not.toHaveBeenCalled();
    });

    it('reports a failed upload and creates no resume', async () => {
        const { client, callsOn } = mockSupabase({
            storage: { upload: { data: null, error: { message: 'Bucket is full' } } },
        });

        await expect(uploadResumeFile(client, file('cv.pdf', PDF))).rejects.toThrow(
            'Bucket is full',
        );
        expect(callsOn('resumes')).toEqual([]);
    });

    it('removes the uploaded file again when the resume cannot be saved', async () => {
        const { client, bucket } = mockSupabase({
            tables: { resumes: { error: { message: 'insert denied' } } },
        });

        await expect(uploadResumeFile(client, file('cv.pdf', PDF))).rejects.toThrow(
            'insert denied',
        );
        expect(bucket.remove).toHaveBeenCalledWith([uploadedPath(bucket)]);
    });
});

describe('replaceResumeFile', () => {
    // The update returns the resume row it changed; row security returns none
    // for another user's resume.
    const updated = { tables: { resumes: { data: [{ id: 'resume-1' }] } } };

    it('points the resume at the new file and removes the previous one', async () => {
        const { client, bucket, callsOn } = mockSupabase({ userId: 'w', ...updated });

        await replaceResumeFile(client, 'resume-1', file('new.docx', DOCX), 'w/old.pdf');

        const path = uploadedPath(bucket);
        expect(path).toMatch(/^w\/.+\.docx$/);
        const calls = callsOn('resumes');
        expect(calls[0]).toEqual([
            'update',
            { file_path: path, file_name: 'new.docx', updated_at: expect.any(Date) },
        ]);
        expect(calls[1]).toEqual(['eq', 'id', 'resume-1']);
        expect(bucket.remove).toHaveBeenCalledTimes(1);
        expect(bucket.remove).toHaveBeenCalledWith(['w/old.pdf']);
    });

    it('keeps the previous file when the resume is not the user’s own', async () => {
        const { client, bucket } = mockSupabase({ tables: { resumes: { data: [] } } });

        await expect(
            replaceResumeFile(client, 'resume-1', file('cv.pdf', PDF), 'u/old.pdf'),
        ).rejects.toThrow('Resume not found.');
        // Only the new upload is cleaned up; the resume still points to the old file.
        expect(bucket.remove).toHaveBeenCalledTimes(1);
        expect(bucket.remove).toHaveBeenCalledWith([uploadedPath(bucket)]);
    });

    it('removes nothing else when the resume had no file', async () => {
        const { client, bucket } = mockSupabase(updated);

        await replaceResumeFile(client, 'resume-1', file('cv.pdf', PDF), null);

        expect(bucket.remove).not.toHaveBeenCalled();
    });

    it('keeps the previous file and removes the new one when the update fails', async () => {
        const { client, bucket } = mockSupabase({
            tables: { resumes: { error: { message: 'update denied' } } },
        });

        await expect(
            replaceResumeFile(client, 'resume-1', file('cv.pdf', PDF), 'u/old.pdf'),
        ).rejects.toThrow('update denied');
        expect(bucket.remove).toHaveBeenCalledTimes(1);
        expect(bucket.remove).toHaveBeenCalledWith([uploadedPath(bucket)]);
    });
});

describe('deleteResume', () => {
    it('deletes the resume and then its file', async () => {
        const { client, bucket, callsOn } = mockSupabase({ tables: { resumes: { count: 1 } } });

        await deleteResume(client, 'resume-1', 'u/cv.pdf');

        expect(callsOn('resumes')).toEqual([
            ['delete', { count: 'exact' }],
            ['eq', 'id', 'resume-1'],
        ]);
        expect(bucket.remove).toHaveBeenCalledWith(['u/cv.pdf']);
    });

    it('does not touch storage for a resume without a file', async () => {
        const { client, bucket } = mockSupabase({ tables: { resumes: { count: 1 } } });

        await deleteResume(client, 'resume-1');

        expect(bucket.remove).not.toHaveBeenCalled();
    });

    it('explains that a resume sent with an application cannot be deleted, and keeps its file', async () => {
        // Row security hides such a resume from the delete, so nothing is deleted
        const { client, bucket } = mockSupabase({ tables: { resumes: { count: 0 } } });

        await expect(deleteResume(client, 'resume-1', 'u/cv.pdf')).rejects.toThrow(
            'This resume was sent with an application, so it cannot be deleted.',
        );
        expect(bucket.remove).not.toHaveBeenCalled();
    });

    it('passes on a database error', async () => {
        const { client, bucket } = mockSupabase({
            tables: { resumes: { error: { message: 'network down' } } },
        });

        await expect(deleteResume(client, 'resume-1', 'u/cv.pdf')).rejects.toThrow('network down');
        expect(bucket.remove).not.toHaveBeenCalled();
    });
});

describe('resumeFileLinks', () => {
    it('makes no request for an empty list', async () => {
        const { client, bucket } = mockSupabase();

        expect(await resumeFileLinks(client, [])).toEqual({});
        expect(bucket.createSignedUrls).not.toHaveBeenCalled();
    });

    it('maps each readable path to its signed link, valid for an hour', async () => {
        const { client, bucket } = mockSupabase({
            storage: {
                createSignedUrls: {
                    data: [
                        { path: 'a/1.pdf', signedUrl: 'https://signed/1', error: null },
                        { path: 'b/2.pdf', signedUrl: '', error: 'Object not found' },
                        { path: 'a/3.pdf', signedUrl: 'https://signed/3', error: null },
                    ],
                },
            },
        });

        const links = await resumeFileLinks(client, ['a/1.pdf', 'b/2.pdf', 'a/3.pdf']);

        expect(bucket.createSignedUrls).toHaveBeenCalledWith(
            ['a/1.pdf', 'b/2.pdf', 'a/3.pdf'],
            3600,
        );
        expect(links).toEqual({ 'a/1.pdf': 'https://signed/1', 'a/3.pdf': 'https://signed/3' });
    });

    it('returns no links when signing fails', async () => {
        const { client } = mockSupabase({
            storage: { createSignedUrls: { data: null, error: { message: 'denied' } } },
        });

        expect(await resumeFileLinks(client, ['a/1.pdf'])).toEqual({});
    });
});

describe('avatars', () => {
    const OLD_URL = `https://x.supabase.co/storage/v1/object/public/${AVATAR_BUCKET}/u/old%20pic.png`;

    it('uploads a new picture, saves its public URL and removes the old picture', async () => {
        const profile = { first_name: 'A', avatar_url: 'https://cdn/new.png' };
        const { client, bucket, callsOn } = mockSupabase({
            userId: 'u',
            tables: { profiles: { data: profile } },
            storage: { publicUrl: 'https://cdn/new.png' },
        });

        const result = await uploadAvatar(client, file('pic.png', 'image/png'), OLD_URL);

        expect(result).toEqual(profile);
        expect(uploadedPath(bucket)).toMatch(/^u\/.+\.png$/);
        expect(callsOn('profiles')[0]).toEqual([
            'update',
            { avatar_url: 'https://cdn/new.png', updated_at: expect.any(Date) },
        ]);
        expect(callsOn('profiles')).toContainEqual(['eq', 'id', 'u']);
        // The old object path is decoded from the URL
        expect(bucket.remove).toHaveBeenCalledWith(['u/old pic.png']);
    });

    it('never removes a picture that is not in the avatars bucket', async () => {
        const { client, bucket } = mockSupabase({ tables: { profiles: { data: {} } } });

        await removeAvatar(client, 'https://lh3.googleusercontent.com/someone.png');

        expect(bucket.remove).not.toHaveBeenCalled();
    });

    it('clears the picture and removes the old file', async () => {
        const { client, bucket, callsOn } = mockSupabase({ tables: { profiles: { data: {} } } });

        await removeAvatar(client, OLD_URL);

        expect(callsOn('profiles')[0]).toEqual([
            'update',
            { avatar_url: null, updated_at: expect.any(Date) },
        ]);
        expect(bucket.remove).toHaveBeenCalledWith(['u/old pic.png']);
    });

    it('keeps the old picture when the profile cannot be updated', async () => {
        const { client, bucket } = mockSupabase({
            tables: { profiles: { data: null, error: { message: 'denied' } } },
        });

        await expect(removeAvatar(client, OLD_URL)).rejects.toThrow('denied');
        expect(bucket.remove).not.toHaveBeenCalled();
    });

    it('refuses a resume PDF as a picture', async () => {
        const { client, bucket } = mockSupabase();

        await expect(uploadAvatar(client, file('cv.pdf', PDF))).rejects.toThrow(
            'This file type is not allowed for a picture.',
        );
        expect(bucket.upload).not.toHaveBeenCalled();
    });
});
