import { useParams } from 'next/navigation';
import { type Drive, type DriveLocation, driveRoutes } from '@/lib/drive';

/** Links that keep the reader where the drive is open: the project tab or the workspace. */
export function useDriveRoutes(drive: Drive) {
   const { projectId } = useParams<{ projectId?: string }>();
   const location: DriveLocation = projectId ? 'own' : 'workspace';
   return { routes: driveRoutes(drive, location), location };
}
