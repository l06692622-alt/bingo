import {linkExterno} from '@/lib/browser';

export default function Depoimento({valor,label}:{valor:string;label:string}) {
  const url=linkExterno(valor);
  return url?<a className="selo" href={url} target="_blank" rel="noopener noreferrer">{label}</a>:<p>{valor}</p>;
}
