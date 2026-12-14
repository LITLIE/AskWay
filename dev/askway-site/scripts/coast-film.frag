#version 300 es
precision highp float;

// All coordinates below refer to the original 1600 × 900 photograph, top first.
uniform sampler2D coast;
uniform sampler2D shell;
uniform sampler2D theatre;
uniform sampler2D ripples;
uniform vec2 size;
uniform float seconds;
uniform bool trailer;
out vec4 pixel;

const float tau = 6.283185307;
const vec3 amber = vec3(1., .55, .21);
const vec3 pearl = vec3(1., .84, .56);

float bell(float x) { return exp(-x*x); }
float noise(vec2 p) { return texture(ripples, p / 256.).r; }
float lightness(vec3 colour) { return dot(colour, vec3(.26,.61,.13)); }

vec3 grade(vec3 c) {
    float v = lightness(c);
    vec3 shade = vec3(.015,.088,.14);
    vec3 tone = mix(shade, vec3(.18,.43,.49), pow(min(v * 1.62,1.), 1.6));
    tone = mix(tone, vec3(1.,.945,.84), smoothstep(.53,.985,v));
    return tone + (c - v) * vec3(.62,.70,.67);
}

// Perspective-compressed facets move in independent directions. Their phases
// are integral multiples of a revolution so the water loops across frame 191→0.
vec3 water(vec2 p, float phase, float sunX) {
    float d = max(.04,p.y - .36);
    vec2 uv = vec2((p.x-.5) * 140.,-128.) / (d + .18);
    vec2 wind = vec2(cos(phase),sin(phase));
    vec2 swell = vec2(cos(phase * 2.),sin(phase * 2.));
    float broad = noise(uv * vec2(.068,.57) + wind * 1.4);
    float medium = noise(uv * vec2(.19,1.03) + swell + broad * 2.);
    float fine = noise(uv * vec2(.48,2.63) + vec2(wind.y,swell.x) + medium * 1.85);
    float facet = .23 * broad + .39 * medium + .38 * fine;
    float streak = bell((p.x - sunX + (broad-.5)*.06)/(.045+d*.156));
    vec3 sea = mix(vec3(.012,.105,.145),vec3(.09,.37,.43),facet);
    sea += vec3(.12,.18,.21) * exp(-4.7*d);
    sea += vec3(.085,.075,.05)*bell((p.x-sunX)/.31);
    float sparkle = smoothstep(.65,.84,facet);
    sea += streak * (.125*amber + pearl*(sparkle*1.8 + .15*facet));
    sea += .19 * sparkle * vec3(.82,.95,1.);
    return sea;
}

// Screen-space reference points traced along the photographed revetment.
float coastEdge(float x) {
    if(x < .099) return mix(900.,809.,x/.099);
    if(x < .182) return mix(809.,744.,(x-.099)/.083);
    if(x < .276) return mix(744.,700.,(x-.182)/.094);
    if(x < .716) return mix(700.,557.,(x-.276)/.44);
    return mix(557.,477.,(x-.716)/.284);
}

vec3 evening(vec2 screen, float t) {
    bool portrait = size.y > size.x;
    float phase = tau * t / 8.;
    float push = .5 - .5*cos(phase);
    float travel = sin(phase);
    vec2 p = screen;
    if (portrait) {
        // The lower third is a continuous sea, leaving room for the HTML title.
        p = (screen - vec2(.5,.305)) * vec2(.52,1.64346) + vec2(.648,.41);
    }
    vec2 pivot = vec2(.642,.42);
    float zoom = 1.035 + push * .096;
    if (trailer) zoom = t < 6. ? 1.016+t*.047 : 1.28 - .053*(t-11.5);
    p = pivot + (p - pivot) / zoom;
    p += vec2(.011*travel, .006*(1.-cos(phase)));
    float sky = 1. - smoothstep(.145,.225,p.y);
    float cloudShift = sky * (.021*sin(phase) + .012*(1.-cos(phase)));
    float edge = coastEdge(p.x)/900.;
    float sea = smoothstep(edge-.003,edge+.008,p.y);
    vec2 source = vec2(p.x+cloudShift,abs(p.y));
    vec3 photo = texture(coast,source).rgb;
    float l = lightness(photo);
    vec3 c = grade(photo);
    // Grade the atmosphere separately, preserving the real building silhouettes.
    float skyMask = (1.-smoothstep(.21,.334,p.y)) * smoothstep(.46,.70,l);
    vec3 skyTone = mix(vec3(.06,.245,.345),vec3(.995,.66,.426),smoothstep(-.055,.32,p.y));
    skyTone += (l-.7) * vec3(1.22,1.09,.98) + (photo - l)*vec3(.66,.51,.52);
    skyTone += vec3(.04,.015,0.) * sin(phase + p.x*6.);
    c = mix(c,skyTone,skyMask);
    float sunX = .793 + .006*travel;
    vec2 offset = (p-vec2(sunX,.212)) * vec2(1.778,1.);
    float radius = length(offset);
    float halo = bell(radius/.226);
    c += amber * (.31*halo + .39*bell(radius/.079));
    c += pearl * (.38*bell(radius/.024) + 1.2*(1.-smoothstep(.011,.0125,radius)));
    c += amber * (.036*bell(offset.y/.0025)*bell(offset.x/.38));
    // Keep the white shells luminous against the blue-hour city and hills.
    float theatreMask = smoothstep(.50,.564,p.x)*(1.-smoothstep(.74,.77,p.x))
        * smoothstep(.267,.31,p.y)*(1.-smoothstep(.49,.55,p.y));
    float highlights = smoothstep(.65,.88,l) * theatreMask;
    c += highlights * vec3(.15,.082,.012) * (.9+.1*travel);
    float buildings = smoothstep(.26,.32,p.y) * (1.-smoothstep(.36,.43,p.y));
    c = mix(c,c*vec3(.60,.77,.88),buildings*(1.-highlights));
    if (sea > 0.) {
        vec3 ocean = water(p,phase,sunX);
        if (portrait) ocean *= 1. - .68*smoothstep(.75,1.43,p.y);
        c = mix(c,ocean,sea);
    }
    // Following light on the sea wall, with warm edge light reflected below it.
    float line = (p.y-edge)*900. + 11.;
    float head = fract(t/8.+.59);
    float trail = fract(head - p.x+.024)-.024;
    float energy = exp(-abs(trail)*8.) * smoothstep(-.016,0.,trail)
        * smoothstep(.02,.14,p.x) * (1.-smoothstep(.89,.98,p.x));
    c += (pearl*bell(line/1.25)+amber*.65*bell(line/6.)+amber*.35*bell(line/17.))*(.13+energy);
    c += pearl*bell((line-2.)/4.)*bell((p.x-head)*275.) * energy;
    c += amber*.11*halo;
    c *= 1. - .21*dot(screen-.5,screen-.5);
    if(portrait) c *= .70 + .30*smoothstep(-.12,.10,p.y);
    return c;
}

vec3 closeUp(vec2 screen, float time, bool detail) {
    float aspect = size.x / size.y;
    float ratio = detail ? 850./1133. : 1200./851.;
    vec2 crop = vec2(min(1.,aspect/ratio),min(1.,ratio/aspect));
    float zoom = detail ? 1.17 - time*.135 : 1.04 + time*.17;
    vec2 centre = detail ? vec2(.5,mix(.55,.277,time)) : vec2(.5,.477);
    if (aspect<1. && detail) centre = vec2(mix(.46,.39,time), mix(.557,.488,time));
    if (aspect<1. && !detail) centre = vec2(mix(.64,.683,time),.50);
    centre = clamp(centre, crop/(2.*zoom),1.-crop/(2.*zoom));
    vec2 uv = (screen-.5)*crop/zoom + centre;
    vec3 src = detail ? texture(shell,uv).rgb : texture(theatre,uv).rgb;
    vec3 c = grade(src);
    float sky = smoothstep(.06,.22,src.b-src.r);
    c = mix(c, vec3(.025,.16,.24)+vec3(.18,.49,.60)*lightness(src), sky*.78);
    float sun = bell((screen.x-time*1.6+.28+screen.y*.24)/.19);
    c += amber*(.06+.25*sun)*smoothstep(.26,.92,lightness(src)) * (1.-.75*lightness(c));
    c += amber*.15*bell(length(screen-vec2(.98,.125))/.42);
    return c * (1.-.35*dot(screen-.5,screen-.5));
}

void main() {
    vec2 uv = vec2(gl_FragCoord.x,size.y-gl_FragCoord.y) / size;
    vec3 colour;
    if (!trailer || seconds < 4.35 || seconds >= 11.8) {
        colour = evening(uv,seconds);
    } else if (seconds < 8.15) {
        colour = closeUp(uv,(seconds-4.35)/3.8,true);
    } else {
        colour = closeUp(uv,(seconds-8.15)/3.65,false);
    }
    if (trailer) {
        // Brief light leaks at the cuts, followed by a clean, dark end title.
        float cut = min(abs(seconds-4.35),min(abs(seconds-8.15),abs(seconds-11.8)));
        colour = mix(colour,vec3(1.,.871,.646),.88*bell(cut/.19)*(.55+.45*uv.x));
        colour *= mix(1.,.39,smoothstep(12.45,14.,seconds));
        colour *= smoothstep(0.,.48,seconds) * (1.-smoothstep(15.46,16.,seconds));
    }
    pixel = vec4(clamp(colour,0.,1.),1.);
}
