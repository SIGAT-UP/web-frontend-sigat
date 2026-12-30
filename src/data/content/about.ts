/**
 * Contenido de «Sobre nosotros» (pantalla de inicio de sesión).
 * ⚠️ Texto de ejemplo: reemplaza nombres, cargos, descripciones y contacto por los reales.
 * Cuando exista backend/CMS, este archivo se sustituye por una llamada a la API.
 */
export interface TeamMember { name: string; role: string; bio: string; skills: string[]; initials: string }

export const ABOUT = {
  company: 'Equipo SIGAT',
  tagline: 'Tecnología para cuidar el durazno colombiano',
  intro: 'Somos un equipo de desarrollo de software que construye SIGAT, el Sistema de Información para la Vigilancia de Durazno: una herramienta que conecta a técnicos, agrónomos, productores y administradores para vigilar plagas, registrar lo que pasa en campo y tomar decisiones a tiempo.',
  pillars: [
    { title: 'Misión', text: 'Facilitar la vigilancia fitosanitaria del durazno con información confiable, trazable y disponible en campo y en oficina.' },
    { title: 'Visión', text: 'Ser la plataforma de referencia para el monitoreo de plagas en frutales de Colombia, con datos abiertos a quien los necesita.' },
    { title: 'Valores', text: 'Rigor con los datos, sencillez de uso, trabajo cercano con el campo y transparencia en cada registro.' },
  ],
  team: [
    { name: 'ARIZA TAPIA ADRIAN JOSE', initials: 'AT', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'CAMPO SÁNCHEZ BRAHAYAN ALDHAIR', initials: 'CS', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'CONTRERAS OSPINO ANDRES FELIPE', initials: 'CO', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'DUQUE LEAL KAREN SILVANA', initials: 'DL', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'GUALTEROS AYALA YESSICA TATIANA', initials: 'GA', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'JAIMES CONTRERAS YESSYTH FERNANDO', initials: 'JC', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'MALDONADO SUÁREZ LUIS DAVID', initials: 'MS', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'MENDOZA MEDINA JOAN SEBASTIAN', initials: 'MM', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'REDONDO PERDOMO SANTIAGO ESTEBAN', initials: 'RP', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'SUÁREZ BEDOYA CARLOS ANDRÉS', initials: 'SB', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'VILLAMIZAR FLOREZ GERSON SANTIAGO', initials: 'VF', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'BUGALLO MEJIA DIEGO ANDRES', initials: 'BM', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'CONTRERAS CONTRERAS DIEGO ALEJANDRO', initials: 'CC', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'FLOREZ CAMACHO JHAYDER STIVEN', initials: 'FC', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'FLOREZ PEÑA WILMER SNEYDER', initials: 'FP', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'HERNANDEZ MURILLO DAVID ORLANDO', initials: 'HM', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'JAIME LAMUS ERWIN JONNER', initials: 'JL', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'LEAL MENDEZ JOHAN SEBASTIAN', initials: 'LM', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'MORENO FLÓREZ BRIYITH SAMIRA', initials: 'MF', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'PARADA CASTILLO KEVIN JESÚS', initials: 'PC', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'PARRA PARADA CRISTHIAN DAVID', initials: 'PP', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'RUBIO CHAMARRAVI CAMILA INES', initials: 'RC', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'VERGEL WILCHES CARLOS JULIO', initials: 'VW', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'MAURICIO ALFREDO ZAFRA AYCARDI', initials: 'MA', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
    { name: 'PEDRO ALONSO ARIAS BALCUCHO', initials: 'PA', role: 'Equipo SIGAT', bio: 'Miembro del equipo de desarrollo SIGAT.', skills: ['Desarrollo', 'Colaboración'] },
  ] as TeamMember[],
  contact: { email: 'contacto@sigat.co', location: 'Colombia' },
};
