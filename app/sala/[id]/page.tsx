import SalaView from './view';
export default async function SalaPage({params}:{params:Promise<{id:string}>}){
  return <SalaView id={(await params).id}/>;
}
