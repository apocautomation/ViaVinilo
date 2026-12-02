# Arma las fichas de la Ayuda (D-135) como HTML y las exporta a PNG en alta resolución.
# Uso (desde la raíz): python -I apps/pwa/scripts/make-instructivos.py apps/pwa/public/instructivos apps/web/public/logo-isotipo-blanco.svg "C:/Program Files/Google/Chrome/Application/chrome.exe"
# Las páginas HTML intermedias quedan en una carpeta temporal.
import html
import os
import subprocess
import sys
import tempfile

from PIL import Image

OUT, LOGO, CHROME = sys.argv[1], sys.argv[2], sys.argv[3]
HERE = tempfile.mkdtemp(prefix="instructivos-")
SENTINEL = (0, 255, 0)
RETIRO = "<b>Retiro:</b> elegí la sucursal donde lo retirás cuando mandás el pedido desde la app. No hace falta avisar por otro medio."

SHEETS = [
    {
        "file": "sublimacion-condiciones",
        "service": "Sublimación",
        "title": "Condiciones del servicio",
        "steps": [
            "<b>Tiempo estimado de entrega:</b> en el día, enviando los archivos de 8:00 a 13:00 h.<small>Los pedidos que entran de 13:00 a 15:00 h, para más seguridad, se entregan al día siguiente, según la cantidad de metros y la cola de impresión del momento. Si sale en el día, se avisa.</small>",
            "<b>Pedido mínimo: 50 cm lineales</b>, en los dos anchos (1,58 × 0,50 m / 1,08 × 0,50 m).<small>Podés mandar archivos de 10 a 40 cm de largo, pero se cobra el mínimo de 50 cm lineales.</small>",
            "<b>Los archivos se señan al <em>50%</em>, sin excepción.</b><small>En pedidos de hojas A4 el pago anticipado es obligatorio. La seña se abona en San Juan 714 o en Av. Chile 1822, de 9:00 a 17:00 h, o por transferencia (consultá).</small>",
            RETIRO,
            "<b>En caso de repeticiones es obligatorio traer el papel que presenta la falla</b>, para identificar la causa y seguir mejorando el proceso.<small>Si la falla no se presenta en el mostrador, el pedido se cobra de nuevo.</small>",
        ],
        "note": ("Nueva medida", "Redujimos el área de impresión 1 cm: ahora es de <b>1,57 m y 1,08 m de ancho</b>. Hace falta agregar en las impresiones la banda de color, que evita la caída de inyectores, sobre todo con archivos de colores plenos."),
        "email": "sublimacion@viavinilo.com",
    },
    {
        "file": "sublimacion-requisitos",
        "service": "Sublimación",
        "title": "Requisitos del archivo",
        "steps": [
            "<b>Mandá los archivos en PDF o JPG.</b><small>En JPG, poné la medida real en el detalle para corroborarla. En PDF, convertí todas las fuentes a curvas.</small>",
            "<b>Prepará los archivos para que no superen los <em>5,00 m</em> de largo.</b>",
            "<b>No los mandes espejados:</b> nuestros plotters están configurados para imprimir en espejo.",
            "<b>Renombrá cada archivo con tu nombre</b> (como estás registrado) <b>y la medida real.</b><small>Ejemplo: GRAFICA - CAMISETAS 1 - 1.57X5.00</small>",
            "<b>Aclará el sustrato de papel</b> en el que va a imprimirse: IMP A4 · IMP 1.08 · IMP 1.57.",
        ],
        "note": ("Importante", "Los trabajos de menos de 50 cm se cobran como el mínimo."),
        "email": "sublimacion@viavinilo.com",
    },
    {
        "file": "calandra-condiciones",
        "service": "Calandra",
        "title": "Condiciones del servicio",
        "steps": [
            "<b>Se calandra de lunes a viernes.</b>",
            "<b>Tiempo estimado de entrega: 24 h.</b><small>Si el pedido sale antes, se avisa.</small>",
            "<b>Pedidos de más de 5,00 m:</b> se cobra 1 inicio de calandra + excedente de tela (de 10 a 35 cm).",
            "<b>Pedidos de menos de 5,00 m:</b> se cobran 2 inicios de calandra + excedentes de tela (de 10 a 35 cm).<small>Mínimo 3,00 m para tafeta, ciré, silver, raso, cordura y trucker. Mínimo 1,00 m para el resto de las telas.</small>",
            "<b>Los archivos se señan al <em>50%</em>, sin excepción.</b><small>Seña en efectivo en San Juan 714 o en Av. Chile 1822, de 9:00 a 17:00 h, o por transferencia.</small>",
            "<b>Importante:</b> nuestras máquinas no reconocen el perfil de color <b>Pantone</b>.<small>Prestá atención al exportar con los perfiles de color del formato PDF.</small>",
            "<b>En caso de repeticiones es obligatorio traer la tela que presenta la falla</b>, para identificar la causa y seguir mejorando el proceso.",
            RETIRO,
        ],
        "email": "calandra@viavinilo.com",
    },
    {
        "file": "calandra-requisitos",
        "service": "Calandra",
        "title": "Cómo enviar los archivos",
        "steps": [
            "<b>Armá los archivos según el ancho de la tela</b>, para no exceder su límite.<small>Mirá los anchos en la lista de precios.</small>",
            "<b>No los mandes en modo espejo:</b> las impresoras están configuradas para espejar el archivo automáticamente.",
            "<b>Mandá los archivos en PDF o JPG.</b><small>En PDF, convertí todas las fuentes en curvas. En JPG, poné las medidas en el nombre del archivo.</small>",
            "<b>Indicá el nombre del cliente, el tipo de tela y si es tela de Via Vinilo.</b><small>Si no se indica, el pedido se cancela.</small>",
        ],
        "note": ("Paletas de colores RGB", "Tenemos a disposición el archivo de paletas de colores RGB, para que veas mejor cómo salen los colores (indumentaria deportiva, escolar, etc.). Pasados 7 días de entregada la mercadería no se aceptan reclamos; durante ese período las cámaras de seguridad están a disposición para revisar el seguimiento del trabajo."),
        "email": "calandra@viavinilo.com",
    },
    {
        "file": "gran-formato-requisitos",
        "service": "Gran Formato",
        "title": "Requisitos para enviar archivos",
        "steps": [
            "<b>Prepará tu archivo</b><ul><li>Tamaño real (1:1) o especificá la medida real de impresión.</li><li>Resolución entre 100 y 300 dpi.</li><li>Modo de color: recomendamos RGB.</li><li>Tipografías convertidas a curvas.</li><li>Imágenes y fotos con buena calidad.</li><li>No mandes capturas de pantalla ni imágenes sacadas de WhatsApp.</li></ul>",
            "<b>Formatos aceptados:</b> PDF (recomendado), TIFF, JPG y CDR (solo en impresión + corte).<small>En CorelDraw, el texto convertido a curvas.</small>",
            "<b>Nombre sugerido para tu archivo:</b> CLIENTE_MATERIAL_MEDIDA_CANTIDAD<small>Ejemplo: Viavinilo_Lona_300x150_2u.pdf</small>",
            "<b>Información que acompaña el pedido</b><ul><li>Nombre y apellido o empresa, y teléfono de contacto.</li><li>Tamaño final (ancho × alto) y cantidad.</li><li>Material a imprimir y servicio adicional (corte, laminado, etc.).</li><li>Sucursal de retiro o dirección de entrega, y observaciones.</li></ul>",
            "<b>Archivos pesados:</b> usá un servicio de transferencia, como WeTransfer, Google Drive o Dropbox.",
            "<b>¿Dónde lo mandás?</b><ul><li>Ecosolvente y UV: granformato@viavinilo.com</li><li>Látex: latex@viavinilo.com</li><li>Servicio de corte: cortes@viavinilo.com</li></ul>",
            "<b>Antes de mandarlo, revisá</b><ul><li>Que las medidas sean correctas.</li><li>La ortografía y los textos.</li><li>Que las imágenes se vean nítidas.</li><li>Que el archivo sea el correcto.</li><li>Que las líneas de corte estén en color <em>magenta</em>.</li></ul>",
        ],
        "note": ("Tiempo de producción y reclamos", "La mayoría de los trabajos se producen el mismo día que llegan. Con mucho volumen o alta demanda, el plazo puede pasar al siguiente día hábil. Los reclamos se reciben hasta 72 horas después de entregado el pedido."),
        "email": None,
    },
]

CSS = """
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { background: rgb(0,255,0); }
body { width: 1080px; font-family: "Segoe UI", system-ui, sans-serif; color: #090F38; }
.sheet { background: #F4F7FD; }
header { background: #090F38; color: #fff; padding: 44px 56px 40px; display: flex; align-items: center; gap: 32px; }
header img { height: 64px; }
header .t { flex: 1; }
header .service { font-size: 60px; font-weight: 800; color: #32B1ED; line-height: 1.05; letter-spacing: -0.5px; }
header .title { font-size: 34px; font-weight: 600; margin-top: 6px; }
main { padding: 40px 56px 16px; display: flex; flex-direction: column; gap: 20px; }
.step { background: #fff; border-radius: 22px; padding: 26px 30px; display: flex; gap: 26px; align-items: flex-start; box-shadow: 0 2px 0 #E6EBF9; }
.n { flex: none; width: 58px; height: 58px; border-radius: 50%; background: #00AEEF; color: #fff; font-size: 32px; font-weight: 800; display: flex; align-items: center; justify-content: center; }
.txt { font-size: 31px; line-height: 1.35; padding-top: 6px; }
.txt b { font-weight: 700; }
.txt em { font-style: normal; color: #EC008C; font-weight: 800; }
.txt small { display: block; font-size: 26px; color: #475569; margin-top: 8px; line-height: 1.4; }
.txt ul { margin: 10px 0 0 30px; font-size: 27px; color: #334155; line-height: 1.45; }
.note { margin: 8px 56px 0; border-left: 10px solid #EC008C; background: #fff; border-radius: 16px; padding: 24px 30px; font-size: 27px; line-height: 1.45; color: #334155; }
.note strong { display: block; color: #EC008C; font-size: 30px; margin-bottom: 6px; }
footer { margin-top: 36px; background: #00AEEF; color: #fff; padding: 30px 56px; font-size: 38px; font-weight: 800; text-align: center; }
footer.plain { background: #090F38; font-size: 26px; font-weight: 600; }
"""


def sheet_html(s, logo_uri):
    steps = "".join(f'<div class="step"><div class="n">{i}</div><div class="txt">{t}</div></div>' for i, t in enumerate(s["steps"], 1))
    note = f'<div class="note"><strong>{html.escape(s["note"][0])}</strong>{s["note"][1]}</div>' if s.get("note") else ""
    foot = f'<footer>{html.escape(s["email"])}</footer>' if s["email"] else '<footer class="plain">Via Vinilo · Mayorista gráfico</footer>'
    return f"""<!doctype html><html lang="es"><head><meta charset="utf-8"><style>{CSS}</style></head>
<body><div class="sheet"><header><img src="{logo_uri}" alt=""><div class="t"><div class="service">{html.escape(s["service"])}</div>
<div class="title">{html.escape(s["title"])}</div></div></header><main>{steps}</main>{note}{foot}</div></body></html>"""


def trim(path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    px = im.load()
    bottom = h
    while bottom > 0 and all(px[x, bottom - 1] == SENTINEL for x in range(0, w, 37)):
        bottom -= 1
    im.crop((0, 0, w, bottom)).save(path, optimize=True)
    return w, bottom


os.makedirs(OUT, exist_ok=True)
logo_uri = "file:///" + os.path.abspath(LOGO).replace("\\", "/")
for s in SHEETS:
    page = os.path.join(HERE, s["file"] + ".html")
    with open(page, "w", encoding="utf-8") as f:
        f.write(sheet_html(s, logo_uri))
    png = os.path.join(OUT, s["file"] + ".png")
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=2",
                    "--window-size=1080,2600", f"--screenshot={png}", "file:///" + page.replace("\\", "/")],
                   check=True, capture_output=True)
    print(s["file"], trim(png), os.path.getsize(png))
