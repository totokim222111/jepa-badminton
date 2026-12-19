// Appearance names and sRGB swatches. Zero always selects the tournament model.
export const dyes=[0xd4ff17,0x31ddeb,0xff8041]
export const threads=[0x193938,0xd22c32,0x07899d,0x7f45dc,0xef8a0b]
export const cuffs=[0x142137,0xed3d30,0x17c7c0,0x9b61f5,0xf59c16]
export const sparks=[0xeaffff,0xff4635,0x4de8ff,0xffbf35,0x233648]
export const catalog={
 suit:{label:'球衣',names:['主场','赤羽','潮汐','夜隼','流金'],colors:cuffs,desc:'球衣、短裤、鞋饰与第一视角护腕联动'},
 skin:{label:'球拍',names:['夜航','退潮','赤砂'],colors:dyes,desc:'拍框与拍杆涂装，拍型在阵容页切换'},
 bird:{label:'羽毛球',names:['赛场白','朱红','青岚','紫电','琥珀'],colors:threads,desc:'彩色球头环与羽裙扎线，白色羽片保持清晰'},
 fx:{label:'击球特效',names:['羽尘','焰弧','冰棱','星芒','关闭'],colors:sparks,desc:'触球后短暂出现，只在本机显示'} }
// Opponent faces +Z. Positions are contact coordinates relative to the feet in metres.
export const demos=[
 {name:'正手平抽',kind:'drive',x:-.46,y:1.46,z:.86,rise:.18},
 {name:'反手挑球',kind:'lift',x:.59,y:.62,z:.82,rise:1.02,back:true},
 {name:'网前扑球',kind:'kill',x:-.36,y:1.92,z:.71,rise:-.48},
 {name:'起跳杀球',kind:'jump',x:-.29,y:2.73,z:.48,rise:-.5},
 {name:'鱼跃救球',kind:'dive',x:-.39,y:.34,z:1.48,rise:.62},
 {name:'正手长发',kind:'serve',x:-.08,y:1.1,z:.73,rise:1.18},
 {name:'反手短发',kind:'serve',x:-.08,y:1.1,z:.73,rise:.28,back:true},
 {name:'正手高远',kind:'clear',x:-.42,y:2.46,z:.52,rise:1.04},
 {name:'后场劈吊',kind:'drop',x:-.44,y:2.31,z:.54,rise:-.19},
 {name:'正手杀球',kind:'smash',x:-.32,y:2.49,z:.52,rise:-.52},
 {name:'反手挡杀',kind:'block',x:.52,y:.77,z:.86,rise:.52,back:true},
 {name:'网前轻搓',kind:'net',x:-.46,y:1.31,z:.92,rise:.27},
 {name:'极限反手',kind:'clear',x:1.16,y:2.34,z:.38,rise:1.06,back:true}]
export const swatch=n=>'#'+n.toString(16).padStart(6,'0')
export const artIndex=(o,plain=false)=>o.player+12*o.main+(plain?0:4*(o.skin||0)+48*(o.suit||0))
