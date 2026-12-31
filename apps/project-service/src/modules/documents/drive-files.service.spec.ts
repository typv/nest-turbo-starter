import type { AwsS3Service } from '@app/core';
import type { EntityManager } from '@mikro-orm/core';
import { cleanFileName, DriveFilesService } from './drive-files.service';

jest.mock('@app/core', () => ({ AwsS3Service: class MockAwsS3Service {} }));
jest.mock('@mikro-orm/core', () => ({ EntityManager: class MockEntityManager {} }));
jest.mock('../../data-access', () => ({ TeamDocument: class MockTeamDocument {} }));
jest.mock('./documents-access', () => ({ DocumentsAccess: class MockAccess {} }));
jest.mock('./documents.service', () => ({ DocumentsService: class MockDocuments {} }));

const pendingFile = () => ({
  id: 'file-1',
  kind: 'file',
  name: 'a.png',
  icon: '📎',
  pinned: false,
  workspaceId: 'ws',
  creatorId: 'me',
  fileKey: 'workspaces/ws/drive/key',
  contentType: 'image/png',
  fileSize: 10,
  uploadStatus: 'pending',
  createdAt: new Date(),
  updatedAt: new Date(),
});

function setup(document: Record<string, unknown>, size = 10) {
  const em = {
    findOne: jest.fn().mockResolvedValue(document),
    nativeDelete: jest.fn(),
    flush: jest.fn(),
  };
  const storage = {
    isConfigured: jest.fn().mockReturnValue(true),
    getObjectMetadata: jest.fn().mockResolvedValue({ size }),
    deleteObject: jest.fn(),
    getPresignedPreviewUrl: jest.fn().mockResolvedValue('https://preview'),
  };
  const access = {
    assertMember: jest.fn().mockResolvedValue({ workspaceId: 'ws', projectId: null }),
    creators: jest.fn().mockResolvedValue(new Map()),
  };
  const documents = { getLive: jest.fn().mockResolvedValue({ document }) };
  const service = new DriveFilesService(
    em as unknown as EntityManager,
    access as never,
    documents as never,
    storage as unknown as AwsS3Service,
  );
  return { em, storage, service };
}

describe('DriveFilesService', () => {
  it('records the real size when the upload completes', async () => {
    const document = pendingFile();
    const { service, em } = setup(document, 1234);

    const view = await service.completeUpload('file-1', 'me');

    expect(view.fileSize).toBe(1234);
    expect(document.uploadStatus).toBe('completed');
    expect(em.flush).toHaveBeenCalled();
    expect(view).not.toHaveProperty('fileKey');
  });

  it('removes an object larger than declared limit', async () => {
    const { service, em, storage } = setup(pendingFile(), 51 * 1024 * 1024);

    await expect(service.completeUpload('file-1', 'me')).rejects.toThrow('50 MB');

    expect(storage.deleteObject).toHaveBeenCalledWith('workspaces/ws/drive/key');
    expect(em.nativeDelete).toHaveBeenCalled();
    expect(em.flush).not.toHaveBeenCalled();
  });

  it('does not check storage again for a completed upload', async () => {
    const { service, storage } = setup({ ...pendingFile(), uploadStatus: 'completed' });

    await service.completeUpload('file-1', 'me');

    expect(storage.getObjectMetadata).not.toHaveBeenCalled();
  });

  it.each(['image/svg+xml', 'text/html'])('never previews %s', async (contentType) => {
    const { service, storage } = setup({ ...pendingFile(), contentType });

    await expect(service.getPreviewUrl('file-1', 'me')).rejects.toThrow('previewed');

    expect(storage.getPresignedPreviewUrl).not.toHaveBeenCalled();
  });

  it('keeps Vietnamese names and drops paths and control characters', () => {
    expect(cleanFileName('../x/Đặc tả\u0007.pdf'.normalize('NFD'))).toBe(
      'Đặc tả.pdf'.normalize('NFC'),
    );
    expect(() => cleanFileName('..')).toThrow('valid file name');
  });
});
