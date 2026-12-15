#!/usr/bin/env python3
"""Render two original, loopable Atlas Command orchestral scores.

Requires NumPy, FFmpeg and the macOS GarageBand/Logic sampled instruments.
The build Python bundled in Blender 5.3 also has NumPy. Only the resulting
mixed AAC recordings are distributed to players. Run from any directory.
"""
from functools import lru_cache
import json
from pathlib import Path
import struct
import subprocess
import tempfile
import wave

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
BANK = Path('/Library/Application Support/GarageBand/Instrument Library/Sampler/Sampler Files')
KIT = Path('/Library/Application Support/Logic/EXS Factory Samples/Drum Kit Designer Consolidated'
           '/Drum Kit Designer/Stereo')
HALL = Path('/Library/Audio/Impulse Responses/Apple/01 Large Spaces/02 Halls/03.9s Prince Hall One-OST.SDIR')
RATE = 44100
TAU = 2*np.pi


def midi(label):
    letter = label[0]
    accidental = label[1:-1]
    return ((int(label[-1])+1)*12 + {'c':0,'d':2,'e':4,'f':5,'g':7,'a':9,'b':11}[letter]
            + {'':0, 'b':-1, '#':1}[accidental])


def parts(line):
    """Each pair of bars below contains eight quarter beats."""
    start = 0
    for token in line.split():
        label, duration = token.split(':')
        beats = float(duration)
        if label != 'r':
            yield midi(label), start, beats
        start += beats
    assert start == 8, line


# Each mark names a bass inversion and a voicing for cellos, violas and horns.
VOICINGS = {
    'd':'d2 a2 d3 f3 a3 d4', 'ds':'d2 a2 d3 e3 a3 c4', 'da':'a1 a2 d3 f3 a3 d4',
    'b':'bb1 f2 bb2 d3 f3 bb3', 'bd':'d2 f2 bb2 d3 f3 bb3', 'c':'c2 g2 c3 e3 g3 c4',
    'cs':'c2 g2 c3 d3 g3 bb3', 'f':'f2 c3 f3 a3 c4 f4', 'fa':'a1 f2 c3 f3 a3 c4',
    'fc':'c2 f2 c3 f3 a3 c4', 'a':'a1 e2 a2 c#3 e3 a3', 'am':'a1 e2 a2 c3 e3 a3',
    'as':'a1 e2 a2 d3 e3 a3', 'g':'g1 g2 d3 g3 bb3 d4', 'gb':'bb1 g2 d3 g3 bb3 d4',
    'gd':'d2 g2 d3 g3 bb3 d4', 'eb':'eb2 bb2 eb3 g3 bb3 eb4',
    'ebg':'g1 g2 bb2 eb3 g3 bb3', 'cm':'c2 g2 c3 eb3 g3 c4', 'bf':'f2 bb2 d3 f3 bb3 d4',
    'dm':'d2 a2 d3 f#3 a3 d4', 'sus':'d2 a2 d3 g3 a3 d4'
}

# "Meridian" in D minor. A falling third answers a rising fourth. At the
# reprise, the horn delays the descent while the lower strings take it first.
CALL = [
    'a3:1.5 d4:.5 d4:2 c4:1.5 a3:.5 f3:2',
    'g3:1 a3:.5 bb3:.5 d4:2 c4:3 r:1',
    'f3:1.5 a3:.5 d4:1.5 e4:.5 f4:2 d4:2',
    'c4:1 bb3:.5 a3:.5 g3:2 a3:3 r:1',
]
ANSWER = [
    'r:1 d3:1 a3:1.5 f3:.5 g3:2 e3:2',
    'f3:2 d3:2 a3:1.5 g3:.5 f3:2',
    'd3:1.5 g3:.5 bb3:1.5 a3:.5 g3:1 f3:1 e3:2',
    'e3:2 d3:1 a2:1 c#3:3 r:1',
]
RISE = [
    'd4:1.5 a3:.5 d4:2 f4:1.5 e4:.5 d4:2',
    'c4:1 f4:2.5 e4:.5 d4:1 c4:1 g3:2',
    'a3:1.5 d4:.5 d4:1.5 f4:.5 g4:2 f4:1 d4:1',
    'e4:2 d4:1 a3:1 c#4:3 r:.5 a3:.5',
]
COMMAND = [
    ('d ds b bd g b as a', .74, 'bones', [
        'r:2 a2:2 d3:3 r:1', 'f3:3 d3:1 bb2:2 a2:2',
        'r:1 d3:1.5 g3:.5 f3:1 d3:3 r:1', 'a2:1 d3:2 e3:1 c#3:2 r:2']),
    ('d da b c d b g as', .92, 'horns', CALL),
    ('d c b fa g c as a', 1.00, 'strings', ANSWER),
    ('b bf f c g eb as a', .68, 'solo', [
        'd3:3 f3:1 bb3:2 a3:1 f3:1', 'a3:2 c4:2 g3:3 r:1',
        'g3:2 bb3:1.5 a3:.5 g3:2 eb3:2', 'd3:2 e3:1 a2:1 c#3:2 r:2']),
    ('d b f c bd g as a', 1.04, 'horns', RISE),
    ('d da b c d b g as', 1.06, 'horns', [
        'a3:1.5 d4:.5 d4:3 c4:1 a3:1 f3:1',
        'g3:1 a3:.5 bb3:.5 d4:2 c4:3 r:1',
        'a3:1.5 d4:.5 f4:2 f4:1 d4:1 bb3:2',
        'd4:1 bb3:.5 a3:.5 g3:2 a3:3 r:1']),
    ('d c b gd g gb as a', .84, 'bones', [
        'r:1 d3:1 a3:1.5 f3:.5 g3:2 e3:2',
        'd3:1 f3:1 bb3:2 g3:2 d3:2', 'bb2:2 d3:1 g3:1 f3:2 d3:2',
        'a2:2 d3:2 c#3:2 r:2'])
]

# "Contour Lines" in G minor. The second theme feels the larger, half-time
# pulse of the first. Sustained notes leave space for concentrating on a task.
STUDY = [
    ('g gd eb ebg cm g sus dm', .81, 'strings', [
        'r:1 d3:2 g3:1 a3:2 g3:2', 'bb3:3 g3:1 eb3:2 r:2',
        'g3:2 eb3:1 c3:1 d3:3 r:1', 'g3:3 a3:1 f#3:2 d3:2']),
    ('g bf eb b cm eb sus dm', .90, 'solo', [
        'd3:2 g3:1 a3:1 bb3:3 f3:1', 'g3:2 eb3:2 d3:3 r:1',
        'c3:2 g3:2 bb3:2 g3:1 eb3:1', 'd3:1 g3:2 d3:1 f#3:3 r:1']),
    ('eb b f g eb cm sus dm', .92, 'strings', [
        'g3:2 bb3:1 eb4:1 d4:3 bb3:1', 'c4:2 a3:2 bb3:2 g3:2',
        'eb3:1 bb3:2 g3:1 eb3:2 c3:2', 'd3:3 a2:1 d3:3 r:1']),
    ('cm g eb bf cm ebg sus dm', .74, 'bones', [
        'r:2 g2:2 bb2:2 d3:2', 'eb3:3 g3:1 f3:3 r:1',
        'c3:2 eb3:1 g3:1 bb2:2 g2:2', 'a2:1 d3:1 g3:2 f#3:2 r:2']),
    ('g f eb b cm g eb dm', .94, 'solo', [
        'd3:2 g3:1 bb3:1 c4:2 a3:2', 'bb3:2 g3:2 d3:3 r:1',
        'c3:1 g3:2 eb3:1 d3:2 g3:2', 'g3:2 eb3:1 bb2:1 d3:3 r:1']),
    ('g gd eb bf cm ebg sus dm', .83, 'strings', [
        'bb3:3 a3:1 g3:2 d3:2', 'eb3:2 g3:2 f3:3 r:1',
        'c3:1 eb3:1 g3:2 bb3:1 g3:1 eb3:2', 'd3:3 a2:1 d3:2 r:2'])
]


def decode(path, duration=None):
    args = ['ffmpeg','-v','error','-i',str(path)]
    if duration:
        args += ['-t',str(duration)]
    raw = subprocess.check_output(args+['-ar',str(RATE),'-ac','2','-f','f32le','-'])
    return np.frombuffer(raw,'<f4').reshape(-1,2)


@lru_cache(None)
def instrument(name):
    path = {
        'strings':'String Ensemble/*[nm]*.wav',
        'strong':'String Ensemble/*f*.wav',
        'horns':'French Horns/*_sus_mf/*.wav',
        'solo':'Horn Solo/*_sus_mf/*.wav',
        'bones':'Trombones/*_sus_mf/*.wav',
        'brass':'French Horns/*_stac_mf1/*.wav',
        'short':'Trombones/*_stac_mf1/*.wav',
        'tuba':'Tuba Solo/*_sus_mf/*.wav',
    }[name]
    result = []
    for file in sorted(BANK.glob(path)):
        raw = file.read_bytes()
        pos = raw.index(b'smpl')+8
        info = struct.unpack_from('<9I',raw,pos)
        key = info[3]+info[4]/2**32
        if not 18 <= key <= 78:
            continue
        loop = struct.unpack_from('<6I',raw,pos+36)[2:4] if info[7] else None
        with wave.open(str(file)) as source:
            assert source.getsampwidth()==source.getnchannels()==2
            pcm = np.frombuffer(source.readframes(source.getnframes()), '<i2')
            pcm = pcm.astype('f4').reshape(-1,2)/32768
            sr = source.getframerate()
        level = np.sqrt(np.mean(pcm[:min(len(pcm),sr)]**2))
        result.append((key,pcm,sr,loop,max(.054,level)))
    if not result:
        raise FileNotFoundError(path)
    return result


@lru_cache(None)
def hits(kind):
    # Windows in seconds for separate, unaccompanied round-robin hits in
    # Logic's SoCal percussion bank. Find the actual downstroke in each window.
    drum, offsets, duration = {
        'floor':('Toms',[2.54,7.65,10.50,14.08,17.66],.94),
        'low':('Toms',[3.56,4.58,5.60,6.63,11.53],.93),
        'high':('Toms',[24.60,25.62,26.64,27.66,29.71],.92),
        'kick':('Kick',[3.49,4.12,4.75,5.37,6.63],.55),
        'snare':('Snare',[1.84,2.47,3.10,5.77,9.13,9.95],.57),
        'crash':('Crash',[9.58,24.23],4.5)
    }[kind]
    src = decode(KIT/f'SoCal Kit {drum}_consolidated.caf',max(offsets)+duration+.2)
    choices = []
    for offset in offsets:
        at = int((offset-.025)*RATE)
        attack = np.flatnonzero(abs(src[at:at+round(.08*RATE)]).max(axis=1)>.12)
        at += int(attack[0])-round(.004*RATE)
        pcm = src[at:at+int(duration*RATE)].copy()
        pcm[:100] *= np.linspace(0,1,100)[:,None]
        pcm[-4000:] *= np.linspace(1,0,4000)[:,None]**2
        choices.append(pcm/np.sqrt(np.mean(pcm[:8000]**2)))
    return choices


def interpolate(pcm,cursor):
    ix = np.minimum(len(pcm)-2,cursor.astype(int))
    fract = (cursor-ix).astype('f4')[:,None]
    return pcm[ix]*(1-fract)+pcm[ix+1]*fract


class Score:
    def __init__(self,study):
        self.study=study
        self.music=STUDY if study else COMMAND
        self.rng=np.random.default_rng(82927 if study else 93284)
        bars=len(self.music)*8
        bpm=72 if study else 88
        # Make the loop an exact number of AAC frames. Wrap all note tails,
        # percussion decays and reflected sound back into the opening bar.
        n=round(bars*4*60/bpm*RATE/1024)*1024
        self.song=np.zeros((n,2),'f4')
        self.drums=np.zeros_like(self.song)
        self.beat=n/(bars*4*RATE)

    def add(self,bus,start,signal,level,pan):
        at=round(start*RATE)%len(bus)
        n=min(len(bus)-at,len(signal))
        gain=(level*np.sqrt([1-pan,1+pan])).astype('f4')
        bus[at:at+n]+=signal[:n]*gain
        if n<len(signal):
            bus[:len(signal)-n]+=signal[n:]*gain

    def note(self,name,key,start,beats,level,pan=0,art='sustain'):
        root,pcm,sr,loop,rms=min(instrument(name),key=lambda entry:abs(entry[0]-key))
        attack,release,skip,delay={
            'sustain':(.13,.225,0,-.031),
            'phrase':(.073,.175,.023,-.029),
            'pulse':(.020,.109,.089,-.009),
            'short':(.005,.205,0,-.007),
            'swell':(.43,.5,.05,-.01)
        }[art]
        length=beats*self.beat
        t=np.arange(round((length+release)*RATE))/RATE
        rand=self.rng.uniform
        cursor=(t+skip+rand(0,.016))*sr*2**((key-root+rand(-.034,.034))/12)
        if loop:
            lo,hi=loop
            cursor=np.where(cursor>=hi,lo+(cursor-lo)%(hi-lo),cursor)
        else:
            cursor=cursor[cursor<len(pcm)-2]
            t=t[:len(cursor)]
        amp=np.sin(np.minimum(t/attack,1)*TAU/4)**1.6
        amp*=np.cos(np.clip((t-length)/release,0,1)*TAU/4)**1.7
        if art=='pulse':
            amp*=np.exp(-t*4.0)
        else:
            amp*=.85+.20*np.sin(np.minimum(t/length,1)*TAU/2)
        snd=interpolate(pcm,cursor)
        width=.87 if name in ('strings','strong') else .65
        snd=(width*snd+(1-width)*snd.mean(axis=1)[:,None])*amp[:,None]
        self.add(self.song,start*self.beat+delay+rand(-.011,.012),snd,level*rand(.95,1.05)/rms,pan)

    def hit(self,kind,start,level,pan=0,ratio=1,delay=0):
        bank=hits(kind)
        pcm=bank[self.rng.integers(len(bank))]
        rate=ratio*self.rng.uniform(.974,1.025)
        signal=interpolate(pcm,np.arange(0,len(pcm)-2,rate))
        self.add(self.drums,start*self.beat+delay+self.rng.uniform(-.009,.009),signal,level,pan)

    def kettle(self,key,start,level):
        # Four inharmonic membrane modes follow the chord's bass. The short
        # pitch fall adds weight even on speakers that roll off below 90 Hz.
        freq=440*2**((key-69)/12)
        t=np.arange(int(RATE*1.88))/RATE
        phase=TAU*freq*(t+.006*(1-np.exp(-37*t)))
        x=sum(strength*np.exp(-decay*t)*np.sin(k*phase)
              for k,strength,decay in [(1,1.65,3.15),(1.503,1.03,4.7),(2.009,.64,5.9),(2.448,.39,7.9)])
        x*=np.minimum(t/.009,1)*np.minimum((1.88-t)/.18,1)
        self.add(self.drums,start*self.beat,x[:,None],level,0)

    def rhythm(self,section,bar,level,key):
        offset=section*32+bar*4
        quiet=self.study or section==3
        # Downbeat, delayed left/right mallets and low response. The response
        # lands on the third beat in the study cue and anticipates it in the map cue.
        self.hit('floor',offset,.93*level,-.13,.91)
        self.hit('kick',offset,.55*level,0,.82,.008)
        self.kettle(key+12 if key<34 else key,offset,.97*level)
        if bar%2==0:
            self.hit('high',offset,.38*level,.39,.96,.026)
        if quiet:
            self.hit('low',offset+2,.46*level,.20,.96)
            if bar%2:
                self.hit('high',offset+3.5,.30*level,-.31,.89)
            if bar in (2,5):
                self.hit('floor',offset+1.5,.27*level,-.24,.93)
            if bar==7:
                self.hit('low',offset+3,.51*level,-.12,.86)
            return

        fill=section in (2,4,5)
        self.hit('low',offset+1.5,.64*level,.27,.89)
        self.hit('high',offset+1.5,.40*level,-.28,1.14,.024)
        if bar%2:
            self.hit('floor',offset+2,.79*level,.11,1.01)
            self.hit('kick',offset+2,.29*level,0,.77)
            self.hit('high',offset+3.5,.46*level,.27,1)
        else:
            self.hit('high',offset+2.5,.30*level,.20,1.17)
            self.hit('floor',offset+3,.80*level,-.17,.93)
        if section in (1,2,4,5):
            self.hit('snare',offset+2,.25*level,.25,.845)
            if fill:
                for dt,v in [(.77,.10),(1,.19),(1.25,.08),(2.73,.11),(3,.20)]:
                    self.hit('snare',offset+dt,v*level,.32,.92)
        if bar in (3,7) and section!=6:
            for dt,v in [(2.75,.29),(3,.46),(3.25,.35),(3.75,.57)]:
                self.hit('high' if dt<3.5 else 'low',offset+dt,v*level,
                         .30 if dt%1 else -.27,1.23-(dt-2.75)*.33)
        if not bar and section in (1,2,4,5):
            self.hit('crash',offset,.145*level,-.19,.89)

    def perform(self):
        for section,(harmony,energy,lead,melody) in enumerate(self.music):
            chords=harmony.split()
            assert len(chords)==8 and len(melody)==4
            base=32*section
            for i,line in enumerate(melody):
                for pitch,start,duration in parts(line):
                    at=base+i*8+start
                    self.note(lead,pitch,at,duration-.05,.86*energy,-.18,'phrase')
                    if not self.study and section in (4,5):
                        self.note('strong',pitch,at,duration-.06,.40*energy,-.44,'phrase')
                        if duration>1:
                            self.note('bones',pitch-12,at,duration-.12,.42*energy,.19)
            for bar,mark in enumerate(chords):
                z=base+bar*4
                bass,fifth,low,mid,high,top=map(midi,VOICINGS[mark].split())
                vol=energy*(.98+.065*np.sin(bar*np.pi/7))
                strong=not self.study and section in (2,4,5)
                soft=self.study or section==3
                drum_level=vol*(.78 if self.study else 1.16)
                self.rhythm(section,bar,drum_level,bass)
                self.note('strings',bass,z,3.78,vol*.52,.18)
                self.note('strings',fifth,z,3.80,vol*.31,-.10)
                self.note('strings',high,z,3.81,vol*.29,-.37,'swell')
                self.note('strings',mid,z,3.78,vol*.33,.29,'swell')
                if soft:
                    self.note('strings',top,z,3.65,vol*.16,-.18,'swell')
                    if section%2:
                        self.note('solo',low,z,2.82,vol*.21,.32,'swell')
                    for t,key,v in [(0,low,.40),(1.5,fifth,.32),(2,low,.38),(3.5,mid,.22)]:
                        self.note('strings',key,z+t,.36,v*vol,.14,'pulse')
                    continue
                # Alternating bows against unequal three-three-two drum groups.
                keys=[low,fifth,low,mid,fifth,low,mid,low]
                if bar%2:
                    keys=[low,fifth,mid,high,low,mid,fifth,mid]
                for j,key in enumerate(keys):
                    if section in (0,6) and j in (1,4,5):
                        continue
                    gain=[.67,.37,.34,.57,.45,.36,.51,.35][j]
                    accent=j in (0,3,6)
                    self.note('strong' if accent else 'strings',key,z+j*.5,.25 if accent else .18,
                              gain*vol,-.26 if accent else .28,'pulse')
                if section!=6 or bar<4:
                    self.note('tuba',bass,z,1.45,vol*.30,.17)
                if strong:
                    self.note('strings',top,z,3.79,.39*vol,-.31,'swell')
                    for dt,pitch in [(0,low),(1.5,mid),(3,fifth)]:
                        self.note('short',pitch,z+dt,.33,.31*vol,.25,'short')
                        self.note('brass',pitch+12,z+dt,.31,.20*vol,-.16,'short')
                elif section==1:
                    self.note('bones',low,z,3.75,.26*vol,.21)

    def finish(self,title,path):
        # Circular convolution wraps both hall decays across the seam.
        hall=decode(HALL)
        n=len(self.song)
        for bus,wet_level in [(self.song,.43 if self.study else .36),(self.drums,.34)]:
            for c in range(2):
                src=bus[:,c]
                kernel=hall[:,c]
                block=65536
                fft=1<<(len(kernel)+block-1).bit_length()
                impulse=np.fft.rfft(kernel,fft)
                wet=np.zeros(n+len(kernel),np.float32)
                for i in range(0,n,block):
                    signal=src[i:i+block]
                    tail=np.fft.irfft(np.fft.rfft(signal,fft)*impulse,fft)[:len(signal)+len(kernel)-1]
                    wet[i:i+len(tail)]+=tail
                wet[:len(kernel)]+=wet[n:]
                src+=wet[:n]*wet_level*np.sqrt(np.mean(src**2)/np.mean(wet[:n]**2))
        mix=self.song+self.drums
        mix-=mix.mean(axis=0)
        rms=np.sqrt(np.mean(mix**2))
        mix=.79*np.tanh(mix/(4.1*rms))
        edge=np.sin(np.linspace(0,np.pi/2,int(.0025*RATE)))[:,None]**2
        mix[:len(edge)]*=edge
        mix[-len(edge):]*=edge[::-1]
        target=-22.5 if self.study else -19.6
        with tempfile.TemporaryDirectory() as temp:
            wav=Path(temp)/'mix.wav'
            with wave.open(str(wav),'wb') as w:
                w.setframerate(RATE)
                w.setsampwidth(2)
                w.setnchannels(2)
                w.writeframes((32767*mix).astype('<i2').tobytes())
            filters='highpass=f=31,equalizer=f=236:t=q:w=1.35:g=-1.6,lowpass=f=13000'
            meter=subprocess.run(['ffmpeg','-hide_banner','-nostats','-i',str(wav),'-af',
                                  filters+',loudnorm=print_format=json','-f','null','-'],
                                 text=True,capture_output=True,check=True).stderr
            values=json.loads(meter[meter.rindex('{'):meter.rindex('}')+1])
            gain=min(target-float(values['input_i']),-3.0-float(values['input_tp']))
            subprocess.run(['ffmpeg','-v','error','-y','-i',str(wav),'-af',filters+f',volume={gain:.3f}dB',
                            '-c:a','aac','-b:a','128k','-movflags','+faststart','-metadata',
                            f'title={title}','-metadata','album=Atlas Command',str(path)],check=True)
            print(f'{title}: {n/RATE:.2f}s, {n//1024} AAC frames, {path.stat().st_size:,} bytes')


if __name__=='__main__':
    for study,title,file in [(False,'Meridian','atlas-command'),(True,'Contour Lines','atlas-study')]:
        cue=Score(study)
        cue.perform()
        cue.finish(title,ROOT/'web'/'assets'/(file+'.m4a'))
