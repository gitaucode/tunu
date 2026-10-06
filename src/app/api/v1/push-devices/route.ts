import { nativeNotificationsResponse } from '@/lib/services/native-notifications-response';
export const dynamic='force-dynamic';
export async function PUT(request:Request){return nativeNotificationsResponse(request,'devices');}
export async function DELETE(request:Request){return nativeNotificationsResponse(request,'devices');}
