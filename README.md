```shell
cat > m6c7l.py <<'EOF'
#                          e=enumerate                  ; import sys  ,time,  #
#                         numpy as n,os                 ,signal;p,v,  m=vars  #
#                         ( ) .get("s")                 or os.system  ("")or  #
#                         print                               ("\33"  "[2J")  #
#                         or  n                               .array  ([(2*y  #
#                         -x*1j                              +k, 0,   c!=35)  #
#                         for y                              , l in   e(open  #
#                         ( sys                              . argv   [ -1],  #
## "rb"))for x,c in e(l)  if 32<c for k   in[0, 1]]).T      ;r=9-9    *m;''' ##
while 1:exec("".join(l[3  :76]for  l in  open(__file__      )  ) [    24: ]) ##
## ''';i,j=n.where(2>abs  (p-p[:,None])  );o=n.arange(      1920)*    0;d=p[ ##
## i]-p[   j];G,   P,V=1  ,4,8;   x,y=n  .int_              ( [-p.    imag,p ##
## .real   /2]);   w=abs  (d)/2   -1;t=  (x+y*             80)[(0     <=x)&( ##
## x<79)   &(0<=   y)&(y  <23)]   ;f=G+  p*0;z             =n.add     .at;h= ##
## " '`"   "-.|"   "//,"  "\\|"   "\\_"  "\\/"             "\x23"     "\n";z ##
## (r,i,   w**2)   ;z(f,  i,w*(   (3-r[  i]-r[            j])*P*      d+(v[i ##
## ]-v[j   ])*V)   /r[i]  );o[t   ]|=8;  o[t+1            ]|=4;t      +=80;o ##
## [t+1]   |=1;o   [t]|=  2;v=v+f/10*m;  signal.signal    (2, 0)      ; o[79 ##
## : :80   ]=16;   print  ("\33""[H"+""  .join(h[c]for   c in o       [ :-1] ##
## ),end   = "")   ;s=p+   v,v,m;time.    sleep(-time.   time()       %.015) ##
####                                                                       ####
###############################################################################
###############################################################################
# Based on "endoh1" by Yusuke Endoh (IOCCC 2012 winner), CC BY-SA 3.0
EOF
python3 m6c7l.py
```
