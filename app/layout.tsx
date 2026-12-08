import type {Metadata} from 'next';
import Link from 'next/link';
import PedraOito from './components/pedra-oito';
import './globals.css';

export const metadata:Metadata={
  title:{default:'Bingo da Sorte',template:'%s | Bingo da Sorte'},
  description:'Escolha uma rodada, acompanhe as pedras ao vivo e confira os resultados.'
};
export const dynamic='force-dynamic';

export default function Layout({children}:{children:React.ReactNode}) {
  return <html lang="pt-BR"><body>
    <header><div className="wrap nav">
      <Link className="brand" href="/"><PedraOito/>Bingo<span className="brand-accent">da Sorte</span></Link>
      <nav aria-label="Navegação"><Link href="/">Rodadas</Link><Link href="/mural">Mural</Link><Link href="/minha-conta">Minha conta</Link></nav>
    </div></header>
    <main className="wrap">{children}</main>
    <footer><div className="wrap footer"><span>Bingo da Sorte</span>
      <nav aria-label="Informações legais"><Link href="/privacidade">Privacidade</Link><Link href="/termos">Termos</Link><Link href="/admin">Administração</Link></nav>
    </div></footer>
  </body></html>;
}
