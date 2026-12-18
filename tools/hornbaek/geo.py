"""ETRS89 / UTM zone 32N (EPSG:25832) <-> WGS84-lon/lat (Krüger-serie, mm-nøjagtig). Ingen eksterne pakker."""
import math
A=6378137.0; F=1/298.257222101; K0=0.9996; E0=500000.0; LON0=math.radians(9.0)
N=F/(2-F)
_a=A/(1+N)*(1+N**2/4+N**4/64)
_al=[N/2-2*N**2/3+5*N**3/16+41*N**4/180, 13*N**2/48-3*N**3/5+557*N**4/1440,
     61*N**3/240-103*N**4/140, 49561*N**4/161280]
_be=[N/2-2*N**2/3+37*N**3/96-N**4/360, N**2/48+N**3/15-437*N**4/1440,
     17*N**3/480-37*N**4/840, 4397*N**4/161280]
_e=math.sqrt(F*(2-F))
def ll2utm(lat,lon):
    p=math.radians(lat);l=math.radians(lon)-LON0
    t=math.sinh(math.atanh(math.sin(p))-_e*math.atanh(_e*math.sin(p)))
    xi=math.atan2(t,math.cos(l)); eta=math.atanh(math.sin(l)/math.sqrt(1+t*t))
    E=eta;Nn=xi
    for j,a in enumerate(_al,1):
        E+=a*math.cos(2*j*xi)*math.sinh(2*j*eta); Nn+=a*math.sin(2*j*xi)*math.cosh(2*j*eta)
    return E0+K0*_a*E, K0*_a*Nn
def utm2ll(E,Nn):
    xi=Nn/(K0*_a); eta=(E-E0)/(K0*_a)
    x1=xi;e1=eta
    for j,b in enumerate(_be,1):
        x1-=b*math.sin(2*j*xi)*math.cosh(2*j*eta); e1-=b*math.cos(2*j*xi)*math.sinh(2*j*eta)
    chi=math.asin(math.sin(x1)/math.cosh(e1))
    p=chi
    for _ in range(8):
        p=math.asin(math.tanh(math.atanh(math.sin(chi))+_e*math.atanh(_e*math.sin(p))))
    lon=LON0+math.atan2(math.sinh(e1),math.cos(x1))
    return math.degrees(p),math.degrees(lon)
