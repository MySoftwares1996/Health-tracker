import subprocess, time, re, json, os, sqlite3, sys, datetime
import xml.etree.ElementTree as ET
HERE=os.path.dirname(os.path.abspath(__file__)); REPO=os.path.dirname(os.path.dirname(HERE))
S=os.environ['S']; APP=os.environ['APP']; OUT=S+'/t/out'; os.makedirs(OUT,exist_ok=True)      # S: a work folder outside the project
RES=[]
def run(a,t=90,b=False):
    try: r=subprocess.run(a,capture_output=True,timeout=t); return r.stdout if b else r.stdout.decode('utf8','replace')+r.stderr.decode('utf8','replace')
    except subprocess.TimeoutExpired: return b'' if b else 'TIMEOUT'
def sh(c,t=90): return run(['adb','shell',c],t)
def tree():
    for _ in range(4):
        o=sh('uiautomator dump /sdcard/u.xml >/dev/null 2>&1; cat /sdcard/u.xml; rm -f /sdcard/u.xml',80)
        i=o.find('<?xml')
        if i>=0:
            try: return list(ET.fromstring(o[i:o.rindex('>')+1]).iter('node'))
            except Exception: pass
        time.sleep(1)
    return []
def words(n): return (n.get('text') or '')+'|'+(n.get('content-desc') or '')
def texts(ns=None): return [w for w in (words(n).strip('|') for n in (ns if ns is not None else tree())) if w]
def find(pat,ns=None,last=False):
    m=[n for n in (ns if ns is not None else tree()) if any(re.search(pat,x) for x in ((n.get('text') or ''),(n.get('content-desc') or '')) if x)]
    return (m[-1] if last else m[0]) if m else None
def box(n): return list(map(int,re.findall(r'-?\d+',n.get('bounds'))))
def mid(n): a=box(n); return (a[0]+a[2])//2,(a[1]+a[3])//2
def wait(pat,t=60,gone=False):
    e=time.time()+t
    while time.time()<e:
        n=find(pat)
        if gone and n is None: return True
        if not gone and n is not None: return n
        time.sleep(.5)
    return None
def tap(p,n=1):
    x,y=p if isinstance(p,tuple) else mid(p)
    sh(';'.join([f'input tap {x} {y}']*n) if n==1 else '&'.join([f'input tap {x} {y}']*n)+'; wait')
def press(pat,t=60,n=1):
    f=wait(pat,t)
    if f is None: raise Exception('not found: '+pat+' | on page: '+' / '.join(texts())[:300])
    tap(f,n); return f
def scroll_to(pat,tries=9,up=False):
    for _ in range(tries):
        ns=tree(); f=find(pat,ns)
        if f is not None:
            b=box(f); H=size()[1]
            if b[3]<H-190 and b[1]>120: return f
        w,h=size(); a,b2=(int(h*.70),int(h*.40)); sh(f'input swipe {w//2} {b2 if up else a} {w//2} {a if up else b2} 400'); time.sleep(.6)
    f=find(pat)
    if f is None: raise Exception('not found by scrolling: '+pat)
    return f
_sz=None
def size():
    global _sz
    if not _sz: _sz=tuple(map(int,re.findall(r'(\d+)x(\d+)',sh('wm size'))[-1]))
    return _sz
def newsize():
    global _sz; _sz=None
def shot(name):
    d=run(['adb','exec-out','screencap','-p'],90,True); open(f'{OUT}/{name}.png','wb').write(d)
def focus():
    o=sh("dumpsys window | grep mCurrentFocus"); return o.strip()
def stop(): sh(f'am force-stop {APP}')
def start(wt=True):
    o=sh(f'am start -W -n {APP}/.MainActivity',120); m=re.search(r'TotalTime: (\d+)',o); return int(m.group(1)) if m else None
def go(path): sh(f"am start -W -a android.intent.action.VIEW -d 'healthtracker:///{path}' {APP}",120)
def crashes(): 
    c=run(['adb','logcat','-b','crash','-d']); return APP in c, c
def anr(): return 'ANR in '+APP in run(['adb','logcat','-d'])
def clearlog(): run(['adb','logcat','-c']); run(['adb','logcat','-b','crash','-c'])
DB=f'/data/data/{APP}/databases/RKStorage'
def seed(db):
    stop(); f=S+'/t/RKStorage'
    if os.path.exists(f): os.remove(f)
    c=sqlite3.connect(f); c.execute('CREATE TABLE catalystLocalStorage (key TEXT PRIMARY KEY, value TEXT NOT NULL)'); c.execute('PRAGMA user_version=1')
    c.execute("INSERT INTO catalystLocalStorage VALUES('MPT_DB_V1',?)",(json.dumps(db),)); c.execute("INSERT INTO catalystLocalStorage VALUES('HT_HC_ASKED','1')"); c.commit(); c.close()
    own=sh(f'stat -c %u /data/data/{APP}').strip()
    sh(f'mkdir -p /data/data/{APP}/databases; rm -f {DB}*'); run(['adb','push',f,DB])
    sh(f'chown -R {own}:{own} /data/data/{APP}/databases; restorecon -R /data/data/{APP}/databases; chmod 660 {DB}')
def load():
    """What the app has saved, put together again from its own pieces."""
    d=S+'/t/pull'; os.makedirs(d,exist_ok=True)
    for x in ('','-wal','-journal','-shm'):
        if os.path.exists(f'{d}/k{x}'): os.remove(f'{d}/k{x}')
        run(['adb','pull',DB+x,f'{d}/k{x}'])
    c=sqlite3.connect(d+'/k'); kv=dict(c.execute('SELECT key,value FROM catalystLocalStorage')); c.close(); return kv
def assembled():
    json.dump(load(),open(S+'/t/kv.json','w')); r=subprocess.run(['node',HERE+'/assemble.mjs'],capture_output=True,text=True,cwd=REPO)
    if r.returncode: raise Exception('assemble '+r.stderr[-300:])
    return json.loads(r.stdout)
def check(name,fn,look=False):
    if len(sys.argv)>1 and not re.search(sys.argv[1],name): return
    t=time.time(); note=''
    try: v=fn(); ok=bool(v[0]) if isinstance(v,tuple) else bool(v); note=str(v[1]) if isinstance(v,tuple) else ''
    except Exception as e: ok=False; note='ERR '+str(e)[:420]
    r='LOOK' if ok and look else 'PASS' if ok else 'FAIL'
    if r=='FAIL':
        try: shot('fail_'+re.sub(r'\W+','_',name)[:40])
        except Exception: pass
    line=f'{r:4} {name:58} {time.time()-t:5.0f}s  {note}'; print(line,flush=True); RES.append(line)
