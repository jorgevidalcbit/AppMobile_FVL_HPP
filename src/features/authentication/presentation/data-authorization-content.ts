/**
 * Texts of the personal data authorization consent: official text of Fundación Valle del Lili
 * (AutorizacionDatosPersonales.docx, received 2026-12-17). Do not edit the wording here: the source
 * copy lives in aidlc-docs/construction/textos-legales/.
 *
 * @author Juan David Romero
 * @version 2.0.0
 */

import type { ConsentContent } from './terms-content';

const DATA_AUTHORIZATION_TEXT = `AUTORIZACION DATOS PERSONALES PLATAFORMA EDUCATIVA CLIC

AUTORIZACIÓN

En cumplimiento de la Ley 1581 de 2012, el Decreto 1074 de 2015 y demás normas que regulan la protección de datos personales en Colombia, declaro que la FUNDACIÓN VALLE DEL LILI me ha informado de manera clara y suficiente acerca del tratamiento que realizará respecto de mis datos personales.

En consecuencia, otorgo de manera libre, previa, expresa, informada e inequívoca mi autorización para que FUNDACIÓN VALLE DEL LILI, en calidad de responsable del tratamiento, recolecte, almacene, consulte, actualice, use, organice, conserve, transmita y, cuando corresponda legalmente, transfiera mis datos personales para las finalidades descritas en la presente autorización y de conformidad con la Política de Tratamiento de Datos Personales institucional.

Finalidades autorizadas. Autorizo expresamente el tratamiento de mis datos personales para:

Gestión de usuarios y acceso a la plataforma:
- Crear y administrar mi cuenta de usuario
- Validar mi identidad cuando resulte necesario
- Gestionar mecanismos de autenticación y recuperación de credenciales
- Administrar los permisos de acceso a los diferentes servicios de la plataforma
- Mantener actualizada la información de mi perfil de usuario
- Gestionar el soporte asociado al acceso y uso de la plataforma

Gestión académica y educativa:
- Gestionar mi inscripción y participación en cursos, programas académicos, entrenamientos, eventos de formación y demás actividades educativas
- Administrar los contenidos académicos a los cuales tenga acceso
- Realizar seguimiento a mi participación y progreso en las actividades de formación
- Gestionar evaluaciones, actividades prácticas, cuestionarios y demás mecanismos de medición académica
- Generar constancias, certificados y demás soportes relacionados con las actividades académicas realizadas
- Mantener y consultar mi historial académico dentro de la plataforma

Personalización de la experiencia educativa:
- Identificar mis áreas temáticas de interés
- Recomendar cursos, contenidos, programas académicos o actividades de formación relacionadas con mi perfil o actividad en la plataforma
- Organizar contenidos de acuerdo con mis preferencias académicas
- Mejorar la experiencia de navegación y aprendizaje dentro de la plataforma.

Gestión administrativa y operativa:
- Atender solicitudes, consultas, peticiones y requerimientos relacionados con los servicios ofrecidos en la plataforma
- Gestionar procesos administrativos asociados a las actividades académicas
- Realizar actividades de soporte funcional y técnico
- Gestionar procesos de inscripción, matrícula o vinculación cuando correspondan
- Gestionar actividades de facturación, recaudo, pagos, devoluciones o validaciones financieras relacionadas con servicios académicos cuando estas resulten aplicables.

Seguridad de la información:
- Controlar el acceso a la plataforma
- Gestionar mecanismos de autenticación y seguridad
- Detectar, prevenir e investigar actividades fraudulentas o accesos no autorizados
- Gestionar incidentes de seguridad de la información
- Mantener registros de auditoría, trazabilidad y monitoreo de actividades realizadas dentro de la plataforma
- Proteger la confidencialidad, integridad y disponibilidad de los servicios tecnológicos institucionales.

Analítica y mejora continua:
- Analizar patrones de uso de la plataforma
- Medir el aprovechamiento de contenidos y recursos educativos
- Generar estadísticas e indicadores institucionales
- Evaluar la efectividad de actividades de formación
- Identificar oportunidades de mejora de contenidos, servicios y funcionalidades
- Apoyar procesos de planeación académica, educativa y tecnológica mediante información consolidada o agregada.

Herramientas inteligentes y apoyo al aprendizaje:
- Utilizar herramientas tecnológicas orientadas a facilitar la búsqueda, organización y acceso a contenidos educativos
- Generar recomendaciones académicas personalizadas basadas en la actividad desarrollada dentro de la plataforma
- Apoyar procesos de aprendizaje mediante funcionalidades tecnológicas que faciliten la interacción con los contenidos académicos.

Estas herramientas tendrán carácter de apoyo y no reemplazan el criterio académico, científico o profesional que corresponda aplicar en cada caso.

Cumplimiento normativo:
- Atención de requerimientos de autoridades competentes
- Cumplimiento de obligaciones legales, regulatorias y contractuales.

Transferencia y transmisión

Autorizo a FUNDACIÓN VALLE DEL LILI para transmitir mis datos personales a proveedores que participen en la operación, administración, alojamiento tecnológico, soporte, autenticación, comunicaciones electrónicas, analítica, almacenamiento de información, gestión académica o demás servicios requeridos para el funcionamiento de la Plataforma Educativa CLIC, quienes actuarán bajo las instrucciones de Fundación y de acuerdo con las medidas de seguridad exigidas por la normativa aplicable.

Igualmente, cuando resulte necesario para el desarrollo de programas académicos, educativos o de cooperación institucional, autorizo la transferencia de mis datos personales a aliados académicos o entidades vinculadas a dichas actividades, bajo el cumplimiento de las exigencias legales aplicables en materia de protección de datos personales.

Derechos del titular

Como titular de los datos personales tengo derecho a:
- Conocer, actualizar y rectificar mis datos personales
- Solicitar prueba de la autorización otorgada
- Ser informado respecto del uso dado a mis datos personales
- Presentar consultas y reclamos relacionados con el tratamiento de mis datos
- Solicitar la supresión de mis datos cuando sea procedente
- Revocar la autorización otorgada cuando sea legalmente posible
- Presentar quejas ante la Superintendencia de Industria y Comercio por infracciones a la normativa de protección de datos personales.

Para ejercer mis derechos como titular podré comunicarme a través de Correo electrónico: datospersonales@fvl.org.co donde se dará trámite a mi solicitud de conformidad con lo establecido por los artículos 14 y 15 de la Ley 1581 de 2012, 20 a 23 del Decreto 1377 de 2013 y demás normas vigentes. Puede consultar nuestra política de tratamiento de datos personales en www.valledellili.org

Declaro que de manera libre, previa, expresa, informada e inequívoca autorizo a la FUNDACIÓN VALLE DEL LILI para recolectar, almacenar, consultar, verificar, actualizar, usar, circular internamente, transmitir y, cuando sea procedente, transferir mis datos personales para las finalidades descritas en el presente documento.`;

export const DATA_AUTHORIZATION_CONTENT: ConsentContent = {
  title: 'Autorización de tratamiento de datos personales',
  text: DATA_AUTHORIZATION_TEXT,
  checkboxLabel: 'He leído y autorizo el tratamiento de mis datos personales',
  linkLabel: 'Ver autorización',
};
