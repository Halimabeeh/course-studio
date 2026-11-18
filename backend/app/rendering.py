"""Local narrated slides. No presenter service, external upload, or paid render API."""

import os
import platform
import shutil
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import imageio_ffmpeg

W, H = 1280, 720
TEAL = "#16d5b0"
INK = "#163d36"


def font(size, bold=False):
    names = [
        os.getenv("STUDIO_FONT_BOLD" if bold else "STUDIO_FONT", ""),
        (
            "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
            if bold
            else "/System/Library/Fonts/Supplemental/Arial.ttf"
        ),
        (
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
            if bold
            else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
        ),
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ]
    for p in names:
        if p and Path(p).is_file():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default(size=size)


def lines(draw, text, f, width):
    result = []
    line = ""
    for word in text.split():
        if draw.textlength((line + " " + word).strip(), font=f) > width and line:
            result.append(line)
            line = ""
        # Split exceptionally long unspaced words too.
        while draw.textlength(word, font=f) > width:
            split = max(1, int(len(word) * width / draw.textlength(word, font=f)) - 1)
            if line:
                result.append(line)
                line = ""
            result.append(word[:split])
            word = word[split:]
        line = (line + " " + word).strip()
    if line:
        result.append(line)
    return result


def text_box(draw, text, box, size=40, bold=False, color=INK):
    x, y, width, height = box
    while size > 16:
        f = font(size, bold)
        wrapped = lines(draw, text, f, width)
        if len(wrapped) * (size * 1.3) <= height:
            break
        size -= 1
    for line in wrapped:
        draw.text((x, y), line, font=f, fill=color)
        y += size * 1.3


def draw_slide(slide, index, total, course_name, output):
    im = Image.new("RGB", (W, H), "#f7faf7")
    d = ImageDraw.Draw(im)
    for x in range(0, W, 32):
        d.line((x, 0, x, H), fill="#e9eeeb")
    for y in range(0, H, 32):
        d.line((0, y, W, y), fill="#e9eeeb")
    d.rounded_rectangle(
        (55, 40, 1225, 680), radius=24, fill="white", outline="#bdd4cb", width=2
    )
    d.rounded_rectangle((80, 65, 218, 98), radius=16, fill="#d7f8ef")
    d.text((94, 73), "COURSE STUDIO", font=font(14, True), fill=INK)
    text_box(d, course_name, (255, 72, 820, 35), 20)
    d.text((1130, 73), f"{index+1:02d}/{total:02d}", font=font(18), fill=INK)
    text_box(d, slide["title"], (100, 135, 1060, 130), 54, True)
    bullets = slide["bullets"]
    layout = slide["layout"]
    if layout == "steps":
        n = len(bullets)
        cw = (1040 - (n - 1) * 40) / n
        for j, point in enumerate(bullets):
            x = int(100 + j * (cw + 40))
            d.rounded_rectangle(
                (x, 310, x + cw, 565),
                radius=20,
                fill="#e4f9f2",
                outline="#b1e4d4",
                width=2,
            )
            d.ellipse((x + 22, 330, x + 70, 378), fill=TEAL)
            d.text((x + 38, 341), str(j + 1), font=font(20, True), fill=INK)
            text_box(d, point, (x + 22, 400, cw - 44, 140), 30, True)
            if j < n - 1:
                d.line((x + cw + 8, 435, x + cw + 30, 435), fill=INK, width=3)
                d.polygon(
                    [(x + cw + 30, 435), (x + cw + 23, 430), (x + cw + 23, 440)],
                    fill=INK,
                )
    elif layout in ("title", "quote"):
        d.rounded_rectangle(
            (100, 290, 1180, 585),
            radius=22,
            fill=TEAL if layout == "title" else "#e9f8f1",
        )
        text_box(d, "  ".join(bullets), (135, 325, 1000, 220), 40, layout == "quote")
    else:
        for j, point in enumerate(bullets):
            y = 290 + j * 101
            d.ellipse((100, y + 10, 126, y + 36), fill=TEAL)
            text_box(d, point, (150, y, 980, 91), 33)
    d.line((100, 610, 1180, 610), fill="#dce7e1", width=2)
    text_box(d, slide["source_ref"], (100, 631, 1040, 30), 17)
    im.save(output, format="PNG")


def available_voice():
    return (platform.system() == "Darwin" and bool(shutil.which("say"))) or bool(
        shutil.which("espeak-ng") or shutil.which("espeak")
    )


def narrate(text, output):
    text_path = output.with_suffix(".txt")
    text_path.write_text(text, encoding="utf-8")
    if platform.system() == "Darwin" and shutil.which("say"):
        subprocess.run(
            ["say", "-r", "155", "-f", str(text_path), "-o", str(output)],
            check=True,
            capture_output=True,
            timeout=180,
        )
    elif binary := (shutil.which("espeak-ng") or shutil.which("espeak")):
        subprocess.run(
            [binary, "-s", "155", "-f", str(text_path), "-w", str(output)],
            check=True,
            capture_output=True,
            timeout=180,
        )
    else:
        raise ValueError(
            "A local voice is needed. macOS uses its built-in say voice; on Linux or Windows install espeak-ng and restart the backend."
        )


def render(slides, course_name, folder, progress):
    folder.mkdir(parents=True, exist_ok=True)
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    parts = []
    for i, slide in enumerate(slides):
        progress(f"Rendering slide {i+1} of {len(slides)}")
        png = folder / f"slide-{i}.png"
        audio = folder / f"voice-{i}.aiff"
        part = folder / f"part-{i}.mp4"
        draw_slide(slide, i, len(slides), course_name, png)
        narrate(slide["narration"], audio)
        args = [
            ffmpeg,
            "-y",
            "-loop",
            "1",
            "-framerate",
            "15",
            "-i",
            str(png),
            "-i",
            str(audio),
            "-vf",
            "fade=t=in:st=0:d=0.3,format=yuv420p",
            "-af",
            "apad=pad_dur=0.5",
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-crf",
            "24",
            "-threads",
            "2",
            "-c:a",
            "aac",
            "-b:a",
            "128k",
            "-shortest",
            str(part),
        ]
        subprocess.run(args, check=True, capture_output=True, timeout=240)
        parts.append(part)
    manifest = folder / "parts.txt"
    manifest.write_text("".join(f"file '{p.name}'\n" for p in parts))
    result = folder / "overview.mp4"
    subprocess.run(
        [
            ffmpeg,
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(manifest),
            "-c",
            "copy",
            "-movflags",
            "+faststart",
            str(result),
        ],
        check=True,
        capture_output=True,
        timeout=120,
    )
    # Keep only the playable artifact; rebuild previews on request.
    for p in folder.iterdir():
        if p != result:
            p.unlink()
    return result
