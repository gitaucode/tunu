import { nativeNotificationsResponse } from '@/lib/services/native-notifications-response';
export const dynamic='force-dynamic';
export async function POST(request:Request,context:{params:Promise<{id:string}>}){return nativeNotificationsResponse(request,'open',(await context.params).id);}
