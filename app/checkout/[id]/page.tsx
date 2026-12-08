import {notFound} from 'next/navigation';
import {id as pedidoId} from '@/lib/validacao';
import CheckoutView from './view';

export default async function CheckoutPage({params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  if(!pedidoId.safeParse(id).success) notFound();
  return <CheckoutView id={id}/>;
}
