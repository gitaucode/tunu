import { nativeNotificationsResponse } from '@/lib/services/native-notifications-response';
export const dynamic='force-dynamic';
export async function GET(request:Request){return nativeNotificationsResponse(request,'preferences');}
export async function PATCH(request:Request){return nativeNotificationsResponse(request,'preferences');}
