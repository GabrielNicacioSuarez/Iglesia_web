import { Link } from "react-router-dom";
import { useSettings } from "@/lib/settings";
import { useMeta } from "@/lib/seo";

// Aviso de privacidad (Ley 29733 y D.S. 016-2024-JUS). Si cambia lo que la web guarda, hay que actualizarlo.
export default function Privacy() {
  useMeta("Aviso de privacidad", "Qué datos recoge la web de la iglesia, para qué y cómo ejercer tus derechos.");
  const { settings: { general: g } } = useSettings();
  const channel = g.email ? <>escribe a <a href={`mailto:${g.email}`}>{g.email}</a> o acércate a {g.address}</>
    : <>acércate a {g.address} o escríbenos desde el <Link to="/contacto">formulario de contacto</Link></>;
  return (
    <article className="wrap article section prose legal">
      <h1>Aviso de privacidad</h1>
      <p>En {g.name} de {g.city}, con domicilio en {g.address}, somos responsables de los datos personales que nos entregas en esta web. Los tratamos según la Ley 29733, de Protección de Datos Personales, y su reglamento (D.S. 016-2024-JUS).</p>

      <h2>Qué datos recogemos y para qué</h2>
      <p><strong>Formulario de contacto:</strong> tu nombre, tu correo y tu mensaje, para responderte, acompañarte y orar contigo. Se guardan en el banco de datos de mensajes de contacto. Tu mensaje puede revelar tus creencias religiosas u otra información sensible, por eso te pedimos tu consentimiento antes de enviarlo.</p>
      <p><strong>Cuentas del equipo:</strong> nombre, correo y contraseña (protegida) de quienes solicitan entrar al panel, para darles acceso según su función.</p>
      <p><strong>Visitas:</strong> páginas vistas, hora, tipo de equipo, sitio desde el que llegaste y un identificador al azar que guardamos en tu navegador (almacenamiento local), para saber cómo se usa la web. Ese identificador distingue tu navegador, pero no lo relacionamos con tu nombre ni tu correo. Puedes borrarlo limpiando los datos del sitio en tu navegador.</p>
      <p><strong>Registro interno:</strong> guardamos quién del equipo cambió cada contenido y cuándo, y quién subió cada archivo. De los mensajes de contacto no se copia su texto en ese registro.</p>

      <h2>Si no nos das tus datos</h2>
      <p>Puedes recorrer toda la web sin dejarnos tu nombre ni tu correo. Solo son obligatorios para enviarnos un mensaje o crear una cuenta; sin ellos no podemos responderte ni darte acceso.</p>

      <h2>Quién puede verlos</h2>
      <p>Los mensajes solo los ven las personas autorizadas de la iglesia (administración, pastor, moderación y secretaría). No vendemos ni regalamos tus datos, y no tomamos decisiones automáticas sobre ti.</p>
      <p>Usamos proveedores que alojan la web y la base de datos en el extranjero, principalmente en Estados Unidos (Neon y Render). La web también carga letras, videos y mapas de Google y YouTube, que pueden recibir datos técnicos de tu conexión.</p>

      <h2>Cuánto tiempo los guardamos</h2>
      <p>El tiempo necesario para atender tu consulta o mientras tengas una cuenta. Puedes pedir en cualquier momento que los eliminemos, incluidas las copias internas.</p>

      <h2>Tus derechos</h2>
      <p>Puedes pedir información y acceso a tus datos, corregirlos, eliminarlos, oponerte a su uso o retirar tu consentimiento. Para hacerlo, {channel}, indicando tu nombre, el correo que usaste y lo que solicitas; podremos pedirte que acredites tu identidad.</p>
      <p>Respondemos en los plazos del reglamento, contados en días hábiles: información, 8; acceso, 20; corrección, eliminación u oposición, 10. Si no te respondemos, puedes reclamar ante la Autoridad Nacional de Protección de Datos Personales.</p>

      <h2>Fotos y testimonios</h2>
      <p>Si apareces en una foto o testimonio publicado y quieres que lo retiremos, pídelo por los mismos medios. Las fotos, nombres o testimonios de menores solo deben publicarse con autorización de su madre, padre o tutor.</p>

      <h2>Menores de edad</h2>
      <p>Si tienes menos de 14 años, pide a tu madre, padre o tutor que envíe el mensaje por ti.</p>

      <p><small>Versión 2 · Actualizado el 1 de enero de 2027.</small></p>
    </article>
  );
}
