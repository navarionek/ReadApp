#!/bin/sh
# Mastering dźwięku (-14 LUFS, jak lubi Instagram) i sklejenie z obrazem. Zmienna KATALOG jak w render.cjs
set -e
cd "$(dirname "$0")"
K="${KATALOG:-wynik}"
python3 muzyka.py
ffmpeg -v error -y -i "$K/dzwiek.wav" -af "highpass=f=38,equalizer=f=70:t=q:w=1:g=-2,equalizer=f=2800:t=q:w=0.9:g=1.5,volume=-1dB,aresample=192000,alimiter=limit=0.80:attack=3:release=60:level=disabled,aresample=48000" -c:a pcm_s16le "$K/master.wav"
ffmpeg -v error -y -i "$K/master.wav" -c:a aac -b:a 192k reklama.m4a
ffmpeg -v error -y -i "$K/obraz.mp4" -i "$K/master.wav" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -movflags +faststart -t 26 "$K/czytanko-reklama.mp4"
