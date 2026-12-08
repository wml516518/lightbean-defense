(function(){const t=document.createElement("link").relList;if(t&&t.supports&&t.supports("modulepreload"))return;for(const s of document.querySelectorAll('link[rel="modulepreload"]'))n(s);new MutationObserver(s=>{for(const o of s)if(o.type==="childList")for(const r of o.addedNodes)r.tagName==="LINK"&&r.rel==="modulepreload"&&n(r)}).observe(document,{childList:!0,subtree:!0});function i(s){const o={};return s.integrity&&(o.integrity=s.integrity),s.referrerPolicy&&(o.referrerPolicy=s.referrerPolicy),s.crossOrigin==="use-credentials"?o.credentials="include":s.crossOrigin==="anonymous"?o.credentials="omit":o.credentials="same-origin",o}function n(s){if(s.ep)return;s.ep=!0;const o=i(s);fetch(s.href,o)}})();const Xe=[{id:"q01",dim:"EI",pole:"E",text:"在陌生的场合里，我通常能比较快地找到可以聊天的人。"},{id:"q02",dim:"EI",pole:"I",text:"热闹的聚会结束后，我常常需要独处一会儿才能恢复精力。"},{id:"q03",dim:"EI",pole:"E",text:"有了新想法，我更愿意先说出来，在交流中把它想清楚。"},{id:"q04",dim:"EI",pole:"I",text:"长时间被打断或应付社交后，我会明显变得烦躁。"},{id:"q05",dim:"EI",pole:"E",text:"周末没有安排时，我更容易想到约人出去，而不是独自待着。"},{id:"q06",dim:"EI",pole:"I",text:"在团队讨论中，我通常先在心里整理好观点，再开口。"},{id:"q07",dim:"EI",pole:"E",text:"认识新朋友对我来说更像一件有趣的事，而不是消耗。"},{id:"q08",dim:"SN",pole:"S",text:"学习新东西时，我需要具体的例子和可操作的步骤。"},{id:"q09",dim:"SN",pole:"N",text:"我经常从一件小事联想到更大的趋势或新的可能性。"},{id:"q10",dim:"SN",pole:"S",text:"做决定前，我倾向于先确认事实、数据和过往经验。"},{id:"q11",dim:"SN",pole:"N",text:"比起沿用成熟的方法，我更喜欢尝试没做过的方式。"},{id:"q12",dim:"SN",pole:"S",text:"我对环境里的细节变化很敏感，比如物品摆放或人的神情。"},{id:"q13",dim:"SN",pole:"N",text:"我常在心里预演未来的几种可能，而不只关注眼前。"},{id:"q14",dim:"SN",pole:"S",text:"阅读时，我更容易记住具体的事实和细节，而不是整体观点。"},{id:"q15",dim:"TF",pole:"T",text:"朋友向我倾诉时，我会先帮 TA 分析问题出在哪里。"},{id:"q16",dim:"TF",pole:"F",text:"做重要决定时，我会认真考虑它对身边人感受的影响。"},{id:"q17",dim:"TF",pole:"T",text:"即使会让人不舒服，我也认为把事实说清楚更重要。"},{id:"q18",dim:"TF",pole:"F",text:"团队气氛变得紧张时，我会很自然地想去缓和关系。"},{id:"q19",dim:"TF",pole:"T",text:"评价一个方案时，我首先看它是否有效、逻辑是否讲得通。"},{id:"q20",dim:"TF",pole:"F",text:"别人难过时，我很容易感同身受，甚至会影响到自己的情绪。"},{id:"q21",dim:"TF",pole:"T",text:"面对冲突，我更倾向于就事论事，而不是照顾每个人的情绪。"},{id:"q22",dim:"JP",pole:"J",text:"出门旅行前，我喜欢把行程和住宿提前安排好。"},{id:"q23",dim:"JP",pole:"P",text:"计划突然被打乱时，我通常能很快适应，甚至觉得也不错。"},{id:"q24",dim:"JP",pole:"J",text:"任务没完成时，我很难真正放松下来。"},{id:"q25",dim:"JP",pole:"P",text:"我更喜欢保留选择，等到最后一刻再决定。"},{id:"q26",dim:"JP",pole:"J",text:"我习惯用清单或日历来管理要做的事。"},{id:"q27",dim:"JP",pole:"P",text:"比起严格的日程，我更喜欢随性一点，看当天状态。"},{id:"q28",dim:"JP",pole:"J",text:"我做事时喜欢有始有终，不喜欢留下半成品。"}],Ze=["EI","SN","TF","JP"],x=Array.from({length:7},(e,t)=>Ze.map(i=>Xe.filter(n=>n.dim===i)[t])).flat(),ze={EI:{dim:"EI",prompt:"临时多出一天完全属于自己的时间，你更想——",options:[{pole:"E",text:"约上朋友，热闹地过"},{pole:"I",text:"一个人待着，安静充电"}]},SN:{dim:"SN",prompt:"接手一个全新的项目，你更希望先看到——",options:[{pole:"S",text:"清晰的步骤和参考案例"},{pole:"N",text:"整体愿景和可探索的空间"}]},TF:{dim:"TF",prompt:"朋友做了一个你不认同的决定，你更可能——",options:[{pole:"T",text:"直接指出问题，帮 TA 看清利弊"},{pole:"F",text:"先理解 TA 的感受，再慢慢说"}]},JP:{dim:"JP",prompt:"一次三天的短途旅行，你更享受——",options:[{pole:"J",text:"提前安排好大致行程"},{pole:"P",text:"到了再说，随性决定"}]}},ae={NT:{name:"构想家",motto:"以逻辑与可能性看世界",color:"#A78BFA",rgb:"167, 139, 250"},NF:{name:"共情者",motto:"以意义与关系看世界",color:"#6FE3C0",rgb:"111, 227, 192"},SJ:{name:"守护者",motto:"以秩序与责任看世界",color:"#7FB3FF",rgb:"127, 179, 255"},SP:{name:"体验者",motto:"以感官与行动看世界",color:"#F2C879",rgb:"242, 200, 121"}},et=["INTJ","INTP","ENTJ","ENTP","INFJ","INFP","ENFJ","ENFP","ISTJ","ISFJ","ESTJ","ESFJ","ISTP","ISFP","ESTP","ESFP"],W={INTJ:{code:"INTJ",name:"观局者",tagline:"先看见全局，再安静地抵达。",description:"你习惯先退后一步，看清系统如何运转，再决定从哪里切入。对你来说，独立、效率和长期方向比热闹更重要。你不太轻易表态，但一旦认定，就会安静而坚定地推进。",strengths:["长线思考","独立判断","把复杂问题结构化"],blindSpots:["容易低估情绪与沟通成本","对低效和重复缺乏耐心","可能把“还没想清楚”当成不行动的理由"],workStyle:"在目标清晰、允许独立推进的环境里，你能把长期方向拆成可执行的路径。",relationships:"你表达在意的方式偏行动而非甜言蜜语，需要主动让对方知道你的在乎。",growth:"练习在方案还没完美时先说出来，让别人有机会和你一起校准。",careers:["战略规划","产品架构","研究","系统工程"],complements:["ENFP","ENTP"]},INTP:{code:"INTP",name:"解构者",tagline:"把世界拆开，看看它为什么这样运转。",description:"你被原理、可能性和未解的问题吸引，喜欢把复杂概念拆到最底层。你不一定急于行动，更享受想清楚的过程。自由探索的空间，往往比明确指令更能让你发挥。",strengths:["概念分析","独立探索","发现逻辑漏洞"],blindSpots:["容易停留在思考","忽略执行细节","对情绪信号反应较慢"],workStyle:"你需要足够的自主权和思考时间，适合研究、构建与持续迭代的工作。",relationships:"你不擅长即时回应情绪，但愿意用认真理解对方的方式表达在意。",growth:"给探索设一个可见的截止点，让好想法有机会变成真实结果。",careers:["研究","软件工程","数据分析","技术写作"],complements:["ENTJ","ESTJ"]},ENTJ:{code:"ENTJ",name:"开路者",tagline:"把方向变成路线，把路线变成结果。",description:"你天然关注目标、资源和下一步，擅长把模糊局面整理成可执行的路径。你愿意做决定，也愿意承担决定带来的压力。对你来说，停滞往往比犯错更难忍受。",strengths:["目标感","资源整合","快速决策"],blindSpots:["节奏过快","忽略他人情绪","容易把不同意见当阻力"],workStyle:"在需要掌舵和破局的位置上，你能迅速建立秩序，并推动团队向前。",relationships:"你希望关系里也有成长和坦诚，但要注意别把亲密关系变成项目管理。",growth:"在推进之前多问一句“你怎么看”，会让你的方向获得更持久的支持。",careers:["管理咨询","创业","运营管理","项目负责人"],complements:["INFP","INTP"]},ENTP:{code:"ENTP",name:"破题者",tagline:"最享受在规则边缘，找到新的解法。",description:"你对新观点有近乎本能的兴奋，喜欢挑战默认设定，在辩论和碰撞中寻找突破口。你学得快、转得快，但也很容易被下一个更有趣的问题带走。",strengths:["快速学习","创意连接","临场应变"],blindSpots:["兴趣转移快","不爱收尾","容易为辩论而辩论"],workStyle:"在需要创新、试验和打破惯性的环境里，你常常是第一个找到新入口的人。",relationships:"你用交流建立连接，但对方有时需要的是被理解，而不是被分析。",growth:"选一件真正重要的事陪它走到最后，你的创造力会更有分量。",careers:["创新产品","市场策略","内容创作","创业"],complements:["INFJ","INTJ"]},INFJ:{code:"INFJ",name:"星语者",tagline:"安静地读懂人，也执着地相信更好的可能。",description:"你对人的情绪和动机有细密的感知，常在不声不响中理解一段关系。你关心意义，也希望自己的选择对他人和世界有真实影响。你温和，但内核有很强的原则。",strengths:["深度共情","意义感","洞察关系"],blindSpots:["过度承担他人的情绪","容易理想化关系","不擅长及时表达不满"],workStyle:"在价值观一致、能看见人的环境里，你会投入得深，也愿意长期陪伴一件事成长。",relationships:"你渴望被真正理解，也需要练习把需求说出口，而不是等对方猜中。",growth:"把“帮助别人”与“消耗自己”分开，你的温柔才能更长久。",careers:["心理咨询","教育","用户研究","公益项目"],complements:["ENTP","ENFP"]},INFP:{code:"INFP",name:"织梦者",tagline:"把感受和理想，织成只属于自己的秩序。",description:"你有一个丰富而私密的内在世界，重视真实、善意和与自己一致的生活方式。你不喜欢被粗糙地定义，也不愿为了合群而放弃重要的感受。创作和独处常是你的充电方式。",strengths:["真实","想象力","价值驱动"],blindSpots:["容易内耗","回避冲突","完美主义导致拖延"],workStyle:"你需要意义感和创作空间，比起竞争，更适合能保留个人风格的工作。",relationships:"你重视深度连接，但容易把不满藏起来，直到某天突然退远。",growth:"让感受变成具体的表达和行动，你的理想会更接近现实。",careers:["写作","设计","心理陪伴","内容策划"],complements:["ENTJ","ESTJ"]},ENFJ:{code:"ENFJ",name:"引路者",tagline:"看见每个人的潜力，并愿意点亮它。",description:"你很容易看见别人的状态和潜力，并愿意主动把大家连接起来。你重视共同愿景，也擅长让团队感到被理解。你给出去的关心很多，需要留意别把自己的需要一直排在最后。",strengths:["凝聚团队","表达感染力","照顾他人"],blindSpots:["过度负责","忽略自己的需求","容易被人际期待绑住"],workStyle:"在需要沟通、带领和成就他人的角色里，你往往能激活整个团队。",relationships:"你善于经营关系，但也要允许自己偶尔不做那个永远懂事的人。",growth:"把一部分关心留给自己，你的边界不会削弱影响力，反而让它更真实。",careers:["团队管理","教育","品牌传播","人力发展"],complements:["INTP","ISTP"]},ENFP:{code:"ENFP",name:"点火者",tagline:"对世界保持火焰般的好奇和连接。",description:"你被可能性、人物和故事吸引，擅长把新想法讲得让人心动。你热情、开放，也很需要真诚的连接。自由和意义感同时在线时，你往往能爆发出惊人的能量。",strengths:["感染力","创意","快速建立关系"],blindSpots:["注意力分散","难以坚持重复任务","情绪起伏较大"],workStyle:"在变化快、需要创意和人的环境里，你能带来气氛，也能打开新的可能。",relationships:"你需要自由，也需要回应；稳定不等于束缚，可以是让你飞得更远的地面。",growth:"给热情配上一点结构和复盘，你的灵感才不会被浪费。",careers:["创意策划","品牌营销","内容创作","社群运营"],complements:["INTJ","INFJ"]},ISTJ:{code:"ISTJ",name:"筑基者",tagline:"用可靠和秩序，让事情真正落地。",description:"你相信可靠、准确和把事情做完的力量。你尊重规则与经验，不轻易承诺，但承诺后会认真交付。你不太喜欢无准备的变动，稳定感让你更能发挥。",strengths:["责任感","细节管理","稳定执行"],blindSpots:["抗拒变化","容易过度谨慎","不擅长表达情绪"],workStyle:"在规则清晰、标准明确的环境里，你是最值得托付的稳定力量。",relationships:"你用持续的行动表达忠诚，但也要让对方知道，沉默不等于不在乎。",growth:"给变化留一点试验空间，你的稳健会因此更有弹性。",careers:["财务","法务","质量管理","行政管理"],complements:["ESFP","ENFP"]},ISFJ:{code:"ISFJ",name:"守灯者",tagline:"记得别人的需要，也守住日常的温度。",description:"你留意细节，也记得别人不经意间提过的需要。你愿意用实际照顾维持关系的温度，常常是团队里让人安心的那个人。你温和，但边界被反复越过时也会悄悄耗尽。",strengths:["体贴","可靠","细节记忆"],blindSpots:["难以拒绝","容易委屈自己","对变化感到焦虑"],workStyle:"在需要耐心、细致和长期陪伴的工作里，你能建立让人信任的秩序。",relationships:"你付出得很具体，也需要练习接受照顾，而不是永远做那个照顾者。",growth:"把“我不方便”说完整，是保护关系，不是破坏关系。",careers:["护理","教育","客户成功","行政支持"],complements:["ESTP","ENTP"]},ESTJ:{code:"ESTJ",name:"掌舵者",tagline:"在混乱里建立规则，推动事情向前。",description:"你擅长组织资源、明确责任，让事情按计划推进。你重视效率和结果，也愿意为秩序承担责任。对你来说，清楚的标准和可衡量的进展很重要。",strengths:["组织力","执行力","明确边界"],blindSpots:["控制欲","不够耐心","容易忽略个体差异"],workStyle:"在需要建立流程、分配资源和拿到结果的位置上，你通常能迅速稳住局面。",relationships:"你可靠、直接，但亲密关系有时需要的是倾听，而不是解决方案。",growth:"在规则之外多看见具体的人，你的领导力会更有温度。",careers:["运营管理","项目管理","销售管理","公共事务"],complements:["ISFP","INFP"]},ESFJ:{code:"ESFJ",name:"聚暖者",tagline:"让一群人在一起时，感觉被照顾、被看见。",description:"你对人际氛围敏感，擅长让每个人都被纳入、被照顾。你重视传统、承诺和具体行动，常通过实际付出来表达在意。你需要被回应，也需要学会把照顾分一些给自己。",strengths:["人际协调","责任感","具体关怀"],blindSpots:["过度在意评价","回避冲突","容易把自己放在最后"],workStyle:"在需要协作、服务和维持关系的环境里，你能让团队运转得更顺畅。",relationships:"你记得很多小事，也很需要被同样记得；这不是贪心，是关系里的回声。",growth:"允许关系里出现一点不舒服的对话，真正的亲近会更稳。",careers:["客户关系","教育","活动策划","人力资源"],complements:["ISTP","INTP"]},ISTP:{code:"ISTP",name:"拆解者",tagline:"先动手拆开，再弄明白它为什么运转。",description:"你更相信手感和实际结果，而不是冗长的讨论。遇到问题时，你习惯先拆开看看，再找到最直接的解决方式。你需要空间和自主权，不喜欢被过度管理。",strengths:["冷静应变","动手能力","实际问题解决"],blindSpots:["不爱表达","抗拒被管理","容易错过长期规划"],workStyle:"在需要现场判断和技术手感的工作里，你往往比会议里更快找到答案。",relationships:"你用行动表达关心，但对方有时也需要一句明确的话。",growth:"把短期解决能力延伸到长期方向，你会拥有更大的自由。",careers:["工程","技术运维","产品测试","应急响应"],complements:["ESFJ","ENFJ"]},ISFP:{code:"ISFP",name:"采风者",tagline:"用感官和行动，收集生活里真实的颜色。",description:"你用感官理解世界，对颜色、质地、氛围和真实的瞬间很敏锐。你重视自由和本心，不喜欢被强迫成某种样子。你常在不声张中，做出很个人化的选择。",strengths:["审美感知","同理心","灵活行动"],blindSpots:["回避冲突","计划性较弱","容易把感受憋在心里"],workStyle:"在能保留个人风格、看得见具体成果的环境里，你会自然地投入。",relationships:"你温柔、随和，但需要练习在关系里明确说出自己的边界。",growth:"把一闪而过的感受记录下来，它们会成为你判断方向的重要线索。",careers:["视觉设计","摄影","手工艺","用户体验"],complements:["ESTJ","ENTJ"]},ESTP:{code:"ESTP",name:"冲浪者",tagline:"在变化真正发生时，最快做出反应。",description:"你对现场变化反应很快，喜欢直接进入问题，而不是先开一场长会。你有行动力和风险承受力，擅长在压力下找到下一步。重复和空谈最容易让你失去耐心。",strengths:["行动力","临场判断","风险承受"],blindSpots:["缺乏耐心","容易冲动","忽略长期后果"],workStyle:"在节奏快、需要现场决策和真实反馈的环境里，你往往能抓住机会。",relationships:"你直接、有趣，但在对方需要慢慢消化情绪时，记得把速度放下来。",growth:"在行动前多看一眼长期代价，你的果断会更可靠。",careers:["销售","创业","危机处理","现场运营"],complements:["ISFJ","INFJ"]},ESFP:{code:"ESFP",name:"现场者",tagline:"把当下过得热烈，也把快乐带给周围的人。",description:"你把注意力放在正在发生的事上，擅长感受气氛、带动情绪。你真诚、直接，也愿意分享快乐。你不喜欢被过度规划，但在真正在意的人和事上会非常投入。",strengths:["感染力","真实表达","适应力"],blindSpots:["容易分心","回避沉重问题","计划性较弱"],workStyle:"在需要表现力、互动和即时反馈的环境里，你能把气氛和体验一起做起来。",relationships:"你让关系变得生动，也需要在热闹之外，留出深谈的空间。",growth:"给快乐留一点长期计划，你会拥有更踏实的选择权。",careers:["活动策划","表演","客户体验","内容创作"],complements:["ISTJ","INTJ"]}};function le(e){return e.includes("N")&&e.includes("T")?"NT":e.includes("N")&&e.includes("F")?"NF":e.includes("S")&&e.includes("J")?"SJ":"SP"}function K(e){return W[e]??W.INFJ}function tt(e){return e in W}const ce=["EI","SN","TF","JP"],q=14,V={EI:{title:"能量来源",short:"能量",first:"E",second:"I",firstName:"外向",secondName:"内向"},SN:{title:"信息方式",short:"信息",first:"S",second:"N",firstName:"实感",secondName:"直觉"},TF:{title:"决策方式",short:"决策",first:"T",second:"F",firstName:"思考",secondName:"情感"},JP:{title:"生活节奏",short:"节奏",first:"J",second:"P",firstName:"判断",secondName:"感知"}};function Ie(e){const t=e.scores.filter(n=>n.clarity==="clear").length;return e.scores.filter(n=>n.clarity==="close").length>=2?{label:"倾向清晰度 · 接近中间",note:"你在不止一个维度上保留了弹性。这份结果更像一张倾向地图，而不是一个固定标签。"}:t>=3?{label:"倾向清晰度 · 清晰",note:"你在多数维度上有比较稳定的偏好，但它们仍然会随情境和阶段变化。"}:{label:"倾向清晰度 · 中等",note:"你的偏好整体可辨，但仍有不少情境会让答案发生移动。这正是人格有意思的地方。"}}function st(e){return Math.max(-2,Math.min(2,Math.round(e)))}function it(e){return Math.round(50+e/q*50)}function nt(e){const t=Math.abs(e);return t>=8?"clear":t>=4?"moderate":"close"}function Fe(e,t){return x.filter(i=>i.dim===t).reduce((i,n)=>{const s=st(e[n.id]??0);return i+(n.pole===V[t].first?s:-s)},0)}function de(e,t=!0){return ce.filter(i=>t&&!x.filter(s=>s.dim===i).every(s=>typeof e[s.id]=="number")?!1:Fe(e,i)===0)}function xe(e,t){return de(e).find(i=>t[i]===void 0)}function Ae(e){return x.every(t=>typeof e[t.id]=="number")}function we(e){return x.filter(t=>typeof e[t.id]=="number").length}function Me(e,t,i,n){const s=V[e],o=Math.max(-q,Math.min(q,t)),r=it(o),a=100-r;return{dim:e,sum:o,firstPole:s.first,secondPole:s.second,dominant:o>=0?s.first:s.second,firstPct:r,secondPct:a,clarity:nt(o),tied:i,tiebreakUsed:n}}function Je(e){const t=ce.map((s,o)=>{const r=Math.max(-q,Math.min(q,Math.round(e[o]??0)));return Me(s,r,r===0,!1)}),i=t.map(s=>s.dominant).join(""),n=le(i);return{type:i,scores:t,profile:K(i),family:n,familyStyle:ae[n]}}function pe(e,t={}){const i=ce.map(o=>{const r=Fe(e,o),a=r===0,l=t[o],c=a&&l!==void 0,d=c?l*2:r;return Me(o,d,a,c)}),n=i.map(o=>o.dominant).join(""),s=le(n);return{type:n,scores:i,profile:K(n),family:s,familyStyle:ae[s]}}function D(e){let t=2166136261;for(let i=0;i<e.length;i+=1)t^=e.charCodeAt(i),t=Math.imul(t,16777619);return t>>>0}function H(e){let t=e||1;return()=>{t+=1831565813;let i=t;return i=Math.imul(i^i>>>15,i|1),i^=i+Math.imul(i^i>>>7,i|61),((i^i>>>14)>>>0)/4294967296}}function Q(e,t=6,i=400){const n=H(D(e)),s=i/2,o=[];for(let r=0;r<t;r+=1){const a=r/t*Math.PI*2+(n()-.5)*.72,l=i*(.17+n()*.28);o.push({x:s+Math.cos(a)*l,y:s+Math.sin(a)*l,r:i*(.006+n()*.008),twinkle:.35+n()*.65})}return o.sort((r,a)=>Math.atan2(r.y-s,r.x-s)-Math.atan2(a.y-s,a.x-s))}function X(e){const t=[];for(let i=0;i<e-1;i+=1)t.push([i,i+1]);return e>=5&&(t.push([0,Math.floor(e/2)]),t.push([1,e-2])),t}function ot(e,t={}){const i=t.size??100,n=t.points??5,s=Q(e,n,i),r=X(n).map(([l,c])=>{const d=s[l],u=s[c];return`<line x1="${d.x.toFixed(1)}" y1="${d.y.toFixed(1)}" x2="${u.x.toFixed(1)}" y2="${u.y.toFixed(1)}" />`}).join(""),a=s.map((l,c)=>`<circle cx="${l.x.toFixed(1)}" cy="${l.y.toFixed(1)}" r="${(i*.012+(c===0?i*.006:0)).toFixed(1)}" />`).join("");return`<svg class="${t.className??"constellation-glyph"}" viewBox="0 0 ${i} ${i}" aria-hidden="true" focusable="false"><g class="constellation-lines">${r}</g><g class="constellation-stars">${a}</g></svg>`}const Le="以下人物的 ENTJ 归类均为第三方推测，未核实为本人公开的正式测评结果。经历来自所列资料；人格关联与自我提醒是本站解读，不代表历史因果或价值认同。",ee={kind:"类型讨论",label:"TalentRank · ENTJ 人物列表与归类争议",url:"https://www.talentrank.io/blog/entj-celebrities"},rt={introduction:"有人用取舍打开局面，有人在推进中碰到边界。读三个不同的人生片段，看看哪些让你熟悉，哪些值得你停一下。",people:[{id:"steve-jobs",name:"史蒂夫·乔布斯",latinName:"STEVE JOBS",initials:"SJ",role:"苹果联合创始人",title:"先决定，什么不做",summary:"回到苹果后，他用一张四格表收拢产品方向。聚焦的力量，也伴随着让团队理解取舍的责任。",story:["1997 年，乔布斯回到苹果时，公司已有繁杂的电脑与周边产品。传记作者沃尔特·艾萨克森在《哈佛商业评论》中记述，他在产品评审中画出一张四格表：一边是消费与专业用户，另一边是桌面与便携。他要求团队围绕四个位置聚焦产品，把资源从不断增加的选项中收回来。","这个片段让人看见明确方向和作出取舍的能力。同一篇文章也谈到他对产品的高标准，以及尖锐管理方式带来的问题。对照自己的工作，你也许熟悉那种迅速看见重点、急着带大家出发的冲动。这里的启发是把取舍讲清楚，让团队能够提出异议、共同完善决定。人物经历不证明某一种人格必然更成功。"],reflection:"你准备砍掉一个方向时，能否先解释依据，再邀请团队指出你可能忽略的代价？",typingLabel:"第三方推测",typingNote:"有来源归为 ENTJ，也有来源归为 ENFP；此处保留争议。",sources:[{kind:"经历资料",label:"Walter Isaacson · The Real Leadership Lessons of Steve Jobs（HBR）",url:"https://hbr.org/2012/04/the-real-leadership-lessons-of-steve-jobs"},ee]},{id:"napoleon",name:"拿破仑·波拿巴",latinName:"NAPOLEON BONAPARTE",initials:"NB",role:"法国历史人物",title:"推进之前，先看边界",summary:"1812 年的俄国战役说明，抵达一个目标并不意味着解决了问题；补给、环境与撤退同样属于计划。",story:["1812 年，拿破仑率军进入俄国。法军最终抵达莫斯科，却没有因此获得期待的和平协议。随着补给和处境恶化，他下令撤退。撤退过程中，饥饿、寒冷与持续的攻击造成了惨重损失。军事目标的推进，没有自动带来政治目标的实现；现实条件也没有因为一个明确的计划而消失。","这段历史涉及战争及其造成的人命代价，不是成功学范本。借它观察决策，可以想到一种值得警惕的惯性：已经投入很多，就更难承认方向需要改变。你可能擅长把人和资源组织起来，也需要给反对意见、退出条件和不确定性留位置。把撤退写进计划，并不削弱行动力；它能提醒我们，目标之外还有必须尊重的边界。"],reflection:"下一次重大投入前，写下什么证据会让你暂停，以及谁有权提出暂停。",typingLabel:"第三方推测",typingNote:"历史人物归类来自后人的传记解读，无法当作本人测评。",sources:[{kind:"经历资料",label:"Wikipedia · French invasion of Russia（含史料引用）",url:"https://en.wikipedia.org/wiki/French_invasion_of_Russia"},ee]},{id:"margaret-thatcher",name:"玛格丽特·撒切尔",latinName:"MARGARET THATCHER",initials:"MT",role:"英国前首相",title:"坚定，也需要听见分歧",summary:"她以立场鲜明著称。任期末围绕欧洲问题的分歧，提醒我们：坚持方向与维系合作需要同时经营。",story:["撒切尔于 1979 年至 1990 年担任英国首相，推动了私有化、放松管制等政策，其影响和代价长期存在争论。英国政府的生平介绍记载，欧洲问题是她执政中的重大困难之一。1990 年 11 月，长期担任外交大臣的杰弗里·豪因不满她对欧洲的态度而辞职，其辞职演说推动了随后发生的领导权危机。","她在党内挑战后最终退出首相职位。这个过程不能被简化为一种性格的结局，但可以成为审视合作的入口：立场清楚时，身边的人是否仍有表达分歧的空间？对习惯果断推进的人来说，异议有时首先听起来像阻力。把它当作有关风险、信任和共识的信息来听，能帮助你判断什么时候坚持，什么时候需要重新建立支持。"],reflection:"当一位长期合作者反对你时，先复述他的担忧，确认理解后再回应。",typingLabel:"第三方推测",typingNote:"依据公开形象的常见归类，未核实为本人公开测评。",sources:[{kind:"经历资料",label:"GOV.UK · Past Prime Ministers: Margaret Thatcher",url:"https://www.gov.uk/government/history/past-prime-ministers/margaret-thatcher"},ee]}],scene:{title:"你已经看见路线，别人还没来得及开口",text:"项目卡住了。你很快把问题列出来，画出目标、分工和时间表。会议终于有了方向，你松了一口气。散会后，那位一直沉默的同事来找你：他负责的环节有个风险，刚才一直没找到机会说。你停了一下，发现自己解决了会议的停滞，却还没有听完问题。下一次，你仍然可以带着清晰的方案入场，也可以在分工之前留出几分钟，问每个人：这条路上，你最担心什么？",question:"最近一次你迅速作出决定时，有没有一个你还没听过的声音？",exercise:"下一次讨论，在公布最终方案前先邀请一个不同意见。听完后复述对方的担忧，再一起确定下一步。"}};function fe(e){return e==="ENTJ"?rt:null}function at(e){const t=H(D(`${e}-sky`)),i=Array.from({length:3},(s,o)=>{const r=Array.from({length:46},()=>{const a=14+t()*472,l=14+t()*472,c=.35+t()*(o===2?1.2:.65);return`<circle cx="${a.toFixed(1)}" cy="${l.toFixed(1)}" r="${c.toFixed(2)}" opacity="${(.2+t()*.65).toFixed(2)}"/>`}).join("");return`<g class="sky-dust sky-dust-${o}">${r}</g>`}).join(""),n=[[70,105],[410,110],[370,390],[95,362],[260,65],[435,290]].map(([s,o],r)=>`<g class="sky-beacon" style="--delay:-${r*1.3}s" transform="translate(${s} ${o})"><circle r="8" fill="url(#sky-halo-${e})"/><path d="M-5 0H5M0-5V5"/><circle r="1.3"/></g>`).join("");return`<div class="sky-atmosphere" aria-hidden="true"><div class="sky-nebula"></div><svg class="sky-field" viewBox="0 0 500 500" focusable="false"><defs><radialGradient id="sky-halo-${e}"><stop stop-color="#e3eeff" stop-opacity=".6"/><stop offset="1" stop-color="#e3eeff" stop-opacity="0"/></radialGradient><linearGradient id="sky-trail-${e}" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#d6eaff" stop-opacity="0"/><stop offset="1" stop-color="#eaf5ff" stop-opacity=".9"/></linearGradient></defs>${i}${n}<g class="sky-meteor sky-meteor-one"><path d="M0 0H95" stroke="url(#sky-trail-${e})"/><circle cx="95" r="1.1"/></g><g class="sky-meteor sky-meteor-two"><path d="M0 0H65" stroke="url(#sky-trail-${e})"/><circle cx="65" r=".9"/></g></svg></div>`}function lt(e,t,i,n,s,o){const r=H(D(`${t}-sky-poster`));e.save(),e.beginPath(),e.rect(n,s,o,o),e.clip();const a=e.createRadialGradient(n+o*.65,s+o*.6,0,n+o*.65,s+o*.6,o*.65);a.addColorStop(0,i),a.addColorStop(1,"transparent"),e.globalAlpha=.17,e.fillStyle=a,e.fillRect(n,s,o,o),e.globalAlpha=1;for(let l=0;l<130;l+=1){const c=n+r()*o,d=s+r()*o,u=.35+r()*1.3;e.beginPath(),e.arc(c,d,u,0,Math.PI*2),e.fillStyle=`rgba(225, 237, 255, ${.12+r()*.6})`,e.fill(),l%23===0&&(e.strokeStyle="rgba(222, 237, 255, 0.55)",e.lineWidth=.6,e.beginPath(),e.moveTo(c-4,d),e.lineTo(c+4,d),e.moveTo(c,d-4),e.lineTo(c,d+4),e.stroke())}e.restore()}const _='"Songti SC", "STSong", "Noto Serif SC", serif',h='"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',ct='Baskerville, "Iowan Old Style", Georgia, serif',k="#F3EFE5",j="#A3AEC5",Re="#66718C";function te(e,t,i,n,s,o){const r=Math.min(o,n/2,s/2);e.beginPath(),e.moveTo(t+r,i),e.arcTo(t+n,i,t+n,i+s,r),e.arcTo(t+n,i+s,t,i+s,r),e.arcTo(t,i+s,t,i,r),e.arcTo(t,i,t+n,i,r),e.closePath()}function dt(e,t,i){const n=[];let s="";const o="。，、；：！？）》」』】…,.!?;:%)]",r="（《「『【([{";for(const a of t){const l=s+a;if(e.measureText(l).width>i&&s){if(o.includes(a)){s=l;continue}if(r.includes(s[s.length-1])){const c=s.slice(-1);s=s.slice(0,-1),n.push(s),s=c+a}else n.push(s),s=a}else s=l}return s&&n.push(s),n}function se(e,t,i,n,s){let o=i;for(const r of t)e.fillText(r,o,n),o+=e.measureText(r).width+s;return o-i-s}function pt(e,t,i,n){const s=e.createLinearGradient(0,0,i,n);s.addColorStop(0,"#05070F"),s.addColorStop(.55,"#090D1A"),s.addColorStop(1,"#0C1122"),e.fillStyle=s,e.fillRect(0,0,i,n);const o=e.createRadialGradient(i*.82,n*.08,20,i*.82,n*.08,620);o.addColorStop(0,"rgba(126, 92, 214, 0.34)"),o.addColorStop(.45,"rgba(80, 58, 150, 0.12)"),o.addColorStop(1,"rgba(5, 7, 15, 0)"),e.fillStyle=o,e.fillRect(0,0,i,n);const r=e.createRadialGradient(i*.18,n*.78,20,i*.18,n*.78,540);r.addColorStop(0,`rgba(${t.familyStyle.rgb}, 0.28)`),r.addColorStop(.5,`rgba(${t.familyStyle.rgb}, 0.07)`),r.addColorStop(1,"rgba(5, 7, 15, 0)"),e.fillStyle=r,e.fillRect(0,0,i,n);const a=H(D(`${t.type}-poster-stars`));for(let l=0;l<160;l+=1){const c=a()*i,d=a()*n,u=a()<.82?.8+a()*1.4:2+a()*2.2;e.beginPath(),e.arc(c,d,u,0,Math.PI*2),e.fillStyle=`rgba(225, 234, 255, ${.12+a()*.48})`,e.fill()}}function ft(e){const t=Q("atlas-brand",5,100);e.save(),e.translate(78,68),e.strokeStyle="rgba(243, 212, 156, 0.7)",e.lineWidth=1;for(const[i,n]of X(5)){const s=t[i],o=t[n];e.beginPath(),e.moveTo(s.x*.62,s.y*.62),e.lineTo(o.x*.62,o.y*.62),e.stroke()}e.fillStyle="#F3D49C";for(const i of t)e.beginPath(),e.arc(i.x*.62,i.y*.62,2.2,0,Math.PI*2),e.fill();e.restore(),e.fillStyle=k,e.font=`500 30px ${_}`,e.fillText("人格星图",148,92),e.fillStyle=Re,e.font=`400 12px ${h}`,e.fillText("PERSONALITY ATLAS",149,116),e.fillStyle=j,e.font=`400 14px ${h}`,e.textAlign="right",e.fillText("16 TYPES  /  28 QUESTIONS",1e3,94),e.textAlign="left"}function ut(e,t,i,n,s){const o=Q(t.type,7,s),r=X(7);e.save(),e.translate(i,n),e.strokeStyle=`rgba(${t.familyStyle.rgb}, 0.2)`,e.lineWidth=1,e.setLineDash([3,7]),e.beginPath(),e.arc(s/2,s/2,s*.46,0,Math.PI*2),e.stroke(),e.setLineDash([]),e.strokeStyle=`rgba(${t.familyStyle.rgb}, 0.72)`,e.lineWidth=1.5;for(const[a,l]of r){const c=o[a],d=o[l];e.beginPath(),e.moveTo(c.x,c.y),e.lineTo(d.x,d.y),e.stroke()}for(const a of o)e.beginPath(),e.arc(a.x,a.y,a.r+1,0,Math.PI*2),e.fillStyle=`rgba(${t.familyStyle.rgb}, 0.16)`,e.fill(),e.beginPath(),e.arc(a.x,a.y,a.r,0,Math.PI*2),e.fillStyle=k,e.fill();e.restore()}function mt(e,t,i,n,s){t.scores.forEach((o,r)=>{const a=V[o.dim],l=i+r*92,c=o.dominant===o.firstPole;e.font=`400 18px ${h}`,e.fillStyle=c?k:j,e.textAlign="left",e.fillText(`${o.firstPole}  ${a.firstName}  ${o.firstPct}%`,s,l),e.fillStyle=c?j:k,e.textAlign="right",e.fillText(`${a.secondName}  ${o.secondPole}  ${o.secondPct}%`,s+n,l);const d=l+16;e.fillStyle="rgba(255,255,255,0.07)",te(e,s,d,n,8,4),e.fill();const u=n*o.firstPct/100;e.fillStyle=c?`rgba(${t.familyStyle.rgb}, 0.92)`:"rgba(255,255,255,0.14)",te(e,s,d,u,8,4),e.fill(),e.fillStyle=c?"rgba(255,255,255,0.14)":`rgba(${t.familyStyle.rgb}, 0.92)`,te(e,s+u,d,n-u,8,4),e.fill()})}function O(e,t){return e.font=`400 25px ${h}`,t.map(i=>{const n=dt(e,i.text,880);return{...i,lines:n,height:(i.label?36:0)+n.length*42+26}})}function C(e,t,i){e.textAlign="left";let n=i;for(const s of t){s.label&&(e.font=`400 16px ${h}`,e.fillStyle="#A3AEC5",e.fillText(s.label,82,n),n+=36),e.font=`400 25px ${h}`,e.fillStyle="rgba(243, 239, 229, 0.8)";for(const o of s.lines)e.fillText(o,82,n),n+=42;n+=26}}function yt(e,t={}){const n=document.createElement("canvas"),s=n.getContext("2d");if(!s)throw new Error("Canvas is not supported in this browser.");const o=Ie(e),r=t.includeStories?fe(e.type):null,a=O(s,[{text:e.profile.tagline}]),l=O(s,[{text:e.profile.description}]),c=O(s,[{text:o.note}]),d=[{title:"你自然带出的优势",kicker:"01 / STRENGTHS",paragraphs:e.profile.strengths.map((p,b)=>({label:`0${b+1}`,text:p}))},{title:"值得留意的盲区",kicker:"02 / BLIND SPOTS",paragraphs:e.profile.blindSpots.map((p,b)=>({label:`0${b+1}`,text:p}))},{title:"在工作与关系里",kicker:"03 / IN CONTEXT",paragraphs:[{label:"WORK STYLE / 工作方式",text:e.profile.workStyle},{label:"RELATIONSHIPS / 关系相处",text:e.profile.relationships},{label:"GROWTH / 成长建议",text:e.profile.growth}]},{title:"可以探索的方向",kicker:"04 / DIRECTIONS",paragraphs:[{label:"EXPLORATION / 探索方向",text:e.profile.careers.join(" · ")},...e.profile.complements.map(p=>{const b=K(p);return{label:`与你互补 / ${p} · ${b.name}`,text:b.tagline}})]},...r?[{title:"与你遥相呼应的人物",kicker:"05 / HUMAN STORIES",paragraphs:[{text:Le},...r.people.flatMap(p=>[{label:`${p.name} / ${p.typingLabel}`,text:`${p.title}。${p.summary}`},{label:"自我提醒",text:p.reflection}]),...["经历资料","类型讨论"].map(p=>({label:p,text:[...new Set(r.people.flatMap(b=>b.sources.filter(R=>R.kind===p).map(R=>R.label)))].join("；")}))]},{title:"回到你的日常",kicker:"06 / EVERYDAY PRACTICE",paragraphs:[{label:"原创情境",text:r.scene.text},{label:"留给你的问题",text:r.scene.question},{label:"下一次，试一件小事",text:r.scene.exercise}]}]:[]].map(p=>({...p,paragraphs:O(s,p.paragraphs)})),u=550,z=u+a[0].height-10,ge=z+54,Y=ge+l[0].height+62,Se=Y+420;let G=Se+c[0].height+58;const Ve=d.map(p=>{const b=G;return G+=146+p.paragraphs.reduce((R,Qe)=>R+Qe.height,0)+38,{...p,top:b}}),be=O(s,[{text:"本结果基于你的自评作答生成，只用于自我探索，不构成心理诊断、职业测评或专业建议。人格会随经历与情境变化，你可以随时重新测试，看看坐标如何移动。"}]),Te=G+100,L=Te+be[0].height+138;n.width=1080,n.height=L,pt(s,e,1080,L),ft(s),s.strokeStyle="rgba(214, 225, 255, 0.1)",s.lineWidth=1,s.strokeRect(56,56,968,L-112),lt(s,e.type,e.familyStyle.color,670,140,340),ut(s,e,702,172,276),s.textAlign="left",s.fillStyle=`rgba(${e.familyStyle.rgb}, 0.9)`,s.font=`400 15px ${h}`,se(s,`${e.familyStyle.name} · ${e.type}`,80,208,2),s.fillStyle=k,s.font=`400 170px ${ct}`,s.fillText(e.type,72,378),s.font=`500 62px ${_}`,s.fillText(e.profile.name,80,466),s.fillStyle=j,s.font=`400 18px ${h}`,s.fillText(e.familyStyle.motto,82,508),C(s,a,u),s.strokeStyle="rgba(214, 225, 255, 0.16)",s.beginPath(),s.moveTo(80,z),s.lineTo(1e3,z),s.stroke(),C(s,l,ge),s.fillStyle=e.familyStyle.color,s.font=`400 18px ${h}`,s.fillText(o.label,82,Y-54),s.fillStyle=j,s.font=`400 15px ${h}`,se(s,"FOUR AXES / 四维倾向",80,Y,1.6),mt(s,e,Y+56,920,80),C(s,c,Se);for(const p of Ve)s.strokeStyle="rgba(214, 225, 255, 0.16)",s.beginPath(),s.moveTo(80,p.top),s.lineTo(1e3,p.top),s.stroke(),s.fillStyle=e.familyStyle.color,s.font=`400 15px ${h}`,se(s,p.kicker,82,p.top+42,1.6),s.fillStyle=k,s.font=`500 38px ${_}`,s.fillText(p.title,82,p.top+98),C(s,p.paragraphs,p.top+156);return s.textAlign="left",s.fillStyle=k,s.font=`400 27px ${_}`,s.fillText("这张图不是结论，是一张可以继续修订的地图。",82,G+34),C(s,be,Te),s.textAlign="left",s.fillStyle=Re,s.font=`400 15px ${h}`,s.fillText("人格星图 · 16 型人格倾向测试",82,L-90),s.textAlign="right",s.fillText("非官方 MBTI · 非临床诊断",998,L-90),s.textAlign="left",n}async function ht(e,t={}){await document.fonts.ready;const i=yt(e,t),n=await new Promise(r=>{i.toBlob(r,"image/png")});if(!n)throw new Error("Could not create the poster image.");const s=URL.createObjectURL(n),o=document.createElement("a");o.href=s,o.download=`人格星图-${e.type}.png`,document.body.appendChild(o),o.click(),o.remove(),window.setTimeout(()=>URL.revokeObjectURL(s),2e3)}function gt(e){const t=fe(e);return t?`
    <section class="result-section story-section" id="personality-stories" aria-labelledby="story-heading">
      <div class="section-heading">
        <span class="mono">05 / HUMAN STORIES</span>
        <h2 id="story-heading">与你遥相<br class="story-heading-break" />呼应的人物</h2>
        <p class="story-edition">ENTJ · 故事档案样板</p>
      </div>
      <div class="story-archive">
        <p class="story-intro">${t.introduction}</p>
        <p class="story-note">${Le}</p>
        <div class="story-list">
          ${t.people.map(i=>`
            <details class="person-story">
              <summary>
                <span class="story-orbit" aria-hidden="true"><span>${i.initials}</span></span>
                <span class="story-preview">
                  <span class="story-person-line"><strong>${i.name}</strong><span class="typing-badge">${i.typingLabel}</span></span>
                  <span class="story-role">${i.role} · ${i.latinName}</span>
                  <span class="story-title">${i.title}</span>
                  <span class="story-summary">${i.summary}</span>
                  <span class="story-toggle"><span class="story-read">读这个故事</span><span class="story-close">收起故事</span><span class="story-toggle-icon" aria-hidden="true">＋</span></span>
                </span>
              </summary>
              <div class="story-body">
                <p class="story-typing-note">类型说明 · ${i.typingNote}</p>
                <div class="story-prose">${i.story.map(n=>`<p>${n}</p>`).join("")}</div>
                <div class="story-reflection"><span class="mono">留给你的一个问题</span><p>${i.reflection}</p></div>
                <div class="story-sources" aria-label="${i.name}的资料来源">
                  ${i.sources.map(n=>`<a href="${n.url}" target="_blank" rel="noopener noreferrer"><span>${n.kind}</span>${n.label}<span aria-hidden="true">↗</span><span class="sr-only">（在新标签页打开）</span></a>`).join("")}
                </div>
              </div>
            </details>
          `).join("")}
        </div>
        <article class="everyday-story" aria-labelledby="everyday-heading">
          <span class="mono">BACK TO YOUR LIFE / 原创情境</span>
          <h3 id="everyday-heading">${t.scene.title}</h3>
          <p>${t.scene.text}</p>
          <p class="everyday-question">${t.scene.question}</p>
          <div class="story-exercise"><span>下一次，试一件小事</span><p>${t.scene.exercise}</p></div>
        </article>
      </div>
    </section>
  `:""}function Oe(e){const t=e.scores.map(i=>i.sum).join(",");return`#r=${e.type}&d=${t}`}function St(e){return`${window.location.origin}${window.location.pathname}${Oe(e)}`}function Ce(){const e=new URLSearchParams(window.location.hash.replace(/^#/,"")),t=e.get("r")?.toUpperCase()??"",i=e.get("d")??"";if(!tt(t))return null;const n=i.split(",").map(o=>Number(o));if(n.length!==4||n.some(o=>!Number.isFinite(o)||o===0))return null;const s=Je(n);return s.type===t?s:null}function bt(e){try{window.history.replaceState(null,"",Oe(e))}catch{}}function ue(){try{window.history.replaceState(null,"",window.location.pathname+window.location.search)}catch{}}async function Tt(e){try{return await navigator.clipboard.writeText(e),!0}catch{try{const t=document.createElement("textarea");t.value=e,t.setAttribute("readonly",""),t.style.position="fixed",t.style.opacity="0",document.body.appendChild(t),t.select();const i=document.execCommand("copy");return t.remove(),i}catch{return!1}}}const me="mbti-atlas-progress-v1",qe="mbti-atlas-last-result-v1",wt=["EI","SN","TF","JP"];function je(e){try{return window.localStorage.getItem(e)}catch{return null}}function Be(e,t){try{window.localStorage.setItem(e,t)}catch{}}function vt(e){try{window.localStorage.removeItem(e)}catch{}}function $t(e){return!e||typeof e!="object"||Array.isArray(e)?!1:Object.values(e).every(t=>typeof t=="number")}function De(){const e=je(me);if(!e)return null;try{const t=JSON.parse(e);if(!$t(t.answers))return null;const i={};if(t.tiebreaks&&typeof t.tiebreaks=="object")for(const n of wt){const s=t.tiebreaks[n];(s===1||s===-1)&&(i[n]=s)}return{answers:t.answers,index:typeof t.index=="number"?t.index:0,tiebreaks:i,updatedAt:typeof t.updatedAt=="number"?t.updatedAt:Date.now()}}catch{return null}}function Nt(e){Be(me,JSON.stringify({...e,updatedAt:Date.now()}))}function He(){vt(me)}function Et(e){const t={type:e.type,sums:e.scores.map(i=>i.sum),createdAt:Date.now()};return Be(qe,JSON.stringify(t)),t}function Ue(){const e=je(qe);if(!e)return null;try{const t=JSON.parse(e);return typeof t.type!="string"||!Array.isArray(t.sums)||t.sums.length!==4||!t.sums.every(i=>typeof i=="number")?null:{type:t.type,sums:t.sums,createdAt:typeof t.createdAt=="number"?t.createdAt:Date.now()}}catch{return null}}function y(e){const t=document.querySelector(e);if(!t)throw new Error(`Missing element: ${e}`);return t}const Pt=y("#landing-view"),kt=y("#test-view"),It=y("#result-view"),P=y("#result-root"),Ft=y("#type-grid"),U=y("#question-panel"),Ye=y("#test-progress-label"),Ge=y("#test-percent"),_e=y("#test-progress-fill"),We=y("#prev-button"),$=y("#resume-button"),ie=y("#toast");let f="landing",g={},T={},m=0,N=[],w=0,I=null,v,ve,S=!1;const F=x.length;function $e(e){return String(e).padStart(2,"0")}function E(e){Pt.hidden=e!=="landing",kt.hidden=e!=="test",It.hidden=e!=="result"}function A(){const e=document.documentElement,t=e.style.scrollBehavior;e.style.scrollBehavior="auto",window.scrollTo(0,0),e.scrollTop=0,document.body.scrollTop=0,window.requestAnimationFrame(()=>{window.scrollTo(0,0),e.style.scrollBehavior=t})}function ne(e){window.clearTimeout(ve),ie.textContent=e,ie.classList.add("is-visible"),ve=window.setTimeout(()=>{ie.classList.remove("is-visible")},2600)}function ye(){const e=De(),t=Ue();if(e&&we(e.answers)>0){if(Ae(e.answers)){const i=xe(e.answers,e.tiebreaks);$.hidden=!1,$.textContent=i?"继续完成校准":"查看上次结果"}else $.hidden=!1,$.textContent=`继续上次测试 · ${we(e.answers)}/${F}`;return}if(t){$.hidden=!1,$.textContent=`查看上次结果 · ${t.type}`;return}$.hidden=!0,$.textContent=""}function Ne(){window.clearTimeout(v),S=!1,f="landing",I=null,E("landing"),ue(),ye(),document.title="人格星图 · 16 型人格倾向测试",A()}function re(){window.clearTimeout(v),g={},T={},m=0,N=[],w=0,I=null,S=!1,f="test",He(),ue(),E("test"),B(),document.title="正在测试 · 人格星图",A()}function J(){Nt({answers:g,index:Math.min(m,F-1),tiebreaks:T})}function B(){window.clearTimeout(v),S=!1;const e=x[m];if(!e){he();return}const t=g[e.id],i=Math.round(m/F*100);Ye.textContent=`QUESTION ${$e(m+1)} / ${F}`,Ge.textContent=`${i}%`,_e.style.width=`${i}%`,We.disabled=m===0;const n=["很不同意","不同意","说不清","同意","很同意"],o=[-2,-1,0,1,2].map((r,a)=>{const l=t===r;return`
        <button
          class="scale-option${l?" is-selected":""}"
          type="button"
          data-value="${r}"
          aria-pressed="${l}"
          aria-label="${n[a]}"
        >
          <span class="scale-dot" aria-hidden="true"></span>
          <span class="scale-label">${n[a]}</span>
        </button>
      `}).join("");U.innerHTML=`
    <div class="question-body" aria-live="polite">
      <div class="question-kicker">QUESTION ${$e(m+1)} · 情境判断</div>
      <h2 class="question-text" id="current-question">${e.text}</h2>
      <div class="scale" role="group" aria-labelledby="current-question" aria-label="选择你对这句话的同意程度">
        ${o}
      </div>
      <p class="question-hint">凭第一反应选择 · 按键盘 1–5 也可以作答</p>
    </div>
  `,J()}function Ee(e){if(f!=="test"||S)return;const t=x[m];t&&(g[t.id]=e,S=!0,J(),U.querySelectorAll("[data-value]").forEach(i=>{const n=Number(i.dataset.value)===e;i.classList.toggle("is-selected",n),i.setAttribute("aria-pressed",String(n)),i.disabled=!0}),v=window.setTimeout(()=>{m+=1,m>=F?he():B()},280))}function he(){const e=de(g);if(e.length>0){N=e;const i=e.find(n=>T[n]===void 0);w=i?e.indexOf(i):0,f="tiebreak",E("test"),document.title="正在完成校准 · 人格星图",Z();return}const t=pe(g,T);M(t)}function Z(){window.clearTimeout(v),S=!1;const e=N[w];if(!e){he();return}const t=ze[e],i=T[e],n=N.length;Ye.textContent=n>1?`CALIBRATION ${w+1} / ${n}`:"FINAL CALIBRATION",Ge.textContent="100%",_e.style.width="100%",We.disabled=!1;const s=t.options.map((o,r)=>{const a=r===0?1:-1,l=i===a;return`
        <button
          class="tiebreak-option${l?" is-selected":""}"
          type="button"
          data-tiebreak="${a}"
          aria-pressed="${l}"
        >
          <span class="option-letter">OPTION ${r===0?"A":"B"}</span>
          <span class="option-text">${o.text}</span>
        </button>
      `}).join("");U.innerHTML=`
    <div class="question-body" aria-live="polite">
      <div class="question-kicker">FINAL CALIBRATION · 平局校准</div>
      <h2 class="question-text" id="current-question">${t.prompt}</h2>
      <p class="tiebreak-intro">
        有一组倾向在你身上几乎同样强。凭直觉选一个更接近此刻你的答案，它会帮我们完成最后的校准。
      </p>
      <div class="tiebreak-options" role="group" aria-labelledby="current-question">
        ${s}
      </div>
      <p class="question-hint">没有正确答案 · 按键盘 1 或 2 也可以选择</p>
    </div>
  `,J()}function Pe(e){if(f!=="tiebreak"||S)return;const t=N[w];t&&(T[t]=e,S=!0,J(),U.querySelectorAll("[data-tiebreak]").forEach(i=>{const n=Number(i.dataset.tiebreak)===e;i.classList.toggle("is-selected",n),i.setAttribute("aria-pressed",String(n)),i.disabled=!0}),v=window.setTimeout(()=>{if(w+=1,w>=N.length){const i=pe(g,T);M(i)}else Z()},300))}function oe(){if(window.clearTimeout(v),S=!1,f==="test"){m>0?(m-=1,B()):Ke();return}f==="tiebreak"&&(w>0?(w-=1,Z()):(m=F-1,f="test",B()))}function Ke(){window.clearTimeout(v),S=!1,J(),f="landing",E("landing"),ue(),ye(),document.title="人格星图 · 16 型人格倾向测试",A()}function ke(){const e=De();if(!e){const t=Ue();if(t){M(Je(t.sums),{persist:!1});return}re();return}if(g=e.answers,T=e.tiebreaks,m=Math.min(Math.max(e.index,0),F-1),I=null,S=!1,window.clearTimeout(v),Ae(g)){const t=xe(g,T);if(t){N=de(g),w=Math.max(0,N.indexOf(t)),f="tiebreak",E("test"),Z(),document.title="正在完成校准 · 人格星图",A();return}const i=pe(g,T);M(i);return}f="test",E("test"),B(),document.title="正在测试 · 人格星图",A()}function xt(e){const t=Q(e.type,7,400),n=X(7).map(([o,r])=>{const a=t[o],l=t[r];return`<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${l.x.toFixed(1)}" y2="${l.y.toFixed(1)}" />`}).join(""),s=t.map(o=>`<circle cx="${o.x.toFixed(1)}" cy="${o.y.toFixed(1)}" r="${o.r.toFixed(1)}" />`).join("");return`
    <svg class="result-constellation" viewBox="0 0 400 400" aria-hidden="true" focusable="false">
      <g class="constellation-lines">${n}</g>
      <g class="constellation-stars">${s}</g>
    </svg>
  `}function At(e){return e.scores.map(t=>{const i=V[t.dim],n=t.dominant===t.firstPole;return`
        <div class="axis-row${n?" first-dominant":""}">
          <div class="axis-labels">
            <span class="${n?"is-dominant":""}">${t.firstPole} ${i.firstName} ${t.firstPct}%</span>
            <span class="${n?"":"is-dominant"}">${i.secondName} ${t.secondPole} ${t.secondPct}%</span>
          </div>
          <div class="axis-bar">
            <i class="axis-fill first" data-width="${t.firstPct}"></i>
            <i class="axis-fill second" data-width="${t.secondPct}"></i>
          </div>
        </div>
      `}).join("")}function M(e,t={}){window.clearTimeout(v),S=!1;const i=t.persist??!0,n=t.clearSavedProgress??!0;f="result",I=e,E("result"),P.style.setProperty("--accent",e.familyStyle.color),P.style.setProperty("--accent-rgb",e.familyStyle.rgb);const s=Ie(e),o=e.profile.complements.map(r=>{const a=K(r);return`
        <article class="complement-card">
          <div class="complement-code">${r}</div>
          <div class="complement-name">${a.name}</div>
          <p>${a.tagline}</p>
        </article>
      `}).join("");P.innerHTML=`
    <div class="result-hero">
      <div>
        <div class="result-eyebrow">YOUR ATLAS · ${e.familyStyle.name}</div>
        <h1 class="result-code">${e.type}</h1>
        <div class="result-name">
          ${e.profile.name}
          <small>${e.familyStyle.motto}</small>
        </div>
        <p class="result-tagline">${e.profile.tagline}</p>
        <div class="clarity-pill">${s.label}</div>
        <p class="result-description">${e.profile.description}</p>
        <div class="result-actions">
          <button class="button button-primary" type="button" data-action="poster">
            下载结果海报 <span class="button-arrow" aria-hidden="true">↓</span>
          </button>
          <button class="button button-ghost" type="button" data-action="copy-link">复制结果链接</button>
          <button class="button button-ghost" type="button" data-action="restart">重新测试</button>
        </div>
        ${fe(e.type)?`
          <div class="poster-story-options">
            <label><input type="checkbox" id="poster-include-stories" />海报附带人物摘要与日常练习</label>
            <button type="button" class="text-button" data-action="story-jump" aria-controls="personality-stories">先读人物故事 <span aria-hidden="true">↓</span></button>
          </div>
        `:""}
      </div>
      <div class="constellation-stage">
        ${at(e.type)}
        ${xt(e)}
        <div class="constellation-caption">CONSTELLATION OF ${e.type} · ${e.profile.name}</div>
      </div>
    </div>

    <div class="dimension-panel">
      <div class="dimension-head">
        <span class="mono">FOUR AXES / 四维倾向</span>
        <span>28 QUESTIONS · 4 DIMENSIONS</span>
      </div>
      ${At(e)}
      <p class="clarity-note">${s.note}</p>
    </div>

    <section class="result-section">
      <div class="section-heading">
        <span class="mono">01 / STRENGTHS</span>
        <h2>你自然带出的优势</h2>
      </div>
      <div class="trait-grid">
        ${e.profile.strengths.map((r,a)=>`
              <div class="trait">
                <span>0${a+1}</span>
                <h3>${r}</h3>
              </div>
            `).join("")}
      </div>
    </section>

    <section class="result-section">
      <div class="section-heading">
        <span class="mono">02 / BLIND SPOTS</span>
        <h2>值得留意的盲区</h2>
      </div>
      <ul class="blind-list">
        ${e.profile.blindSpots.map(r=>`<li>${r}</li>`).join("")}
      </ul>
    </section>

    <section class="result-section">
      <div class="section-heading">
        <span class="mono">03 / IN CONTEXT</span>
        <h2>在工作与关系里</h2>
      </div>
      <div class="life-grid">
        <article class="life-card">
          <h4>WORK STYLE</h4>
          <p>${e.profile.workStyle}</p>
        </article>
        <article class="life-card">
          <h4>RELATIONSHIPS</h4>
          <p>${e.profile.relationships}</p>
        </article>
        <article class="life-card">
          <h4>GROWTH</h4>
          <p>${e.profile.growth}</p>
        </article>
      </div>
    </section>

    <section class="result-section">
      <div class="section-heading">
        <span class="mono">04 / DIRECTIONS</span>
        <h2>可以探索的方向</h2>
      </div>
      <div>
        <div class="career-chips">
          ${e.profile.careers.map(r=>`<span>${r}</span>`).join("")}
        </div>
        <div style="margin-top: 38px">
          <span class="mono">COMPLEMENTARY TYPES / 与你互补</span>
          <div class="complement-grid" style="margin-top: 16px">
            ${o}
          </div>
        </div>
      </div>
    </section>

    ${gt(e.type)}

    <div class="result-foot">
      <p>
        本结果基于你的自评作答生成，只用于自我探索，不构成心理诊断、职业测评或专业建议。
        人格会随经历与情境变化，你可以随时重新测试，看看坐标如何移动。
      </p>
      <button class="text-button" type="button" data-action="restart">重新测试 →</button>
    </div>
  `,requestAnimationFrame(()=>{P.querySelectorAll(".axis-fill").forEach(r=>{r.style.width=`${r.dataset.width??0}%`})}),Et(e),n&&He(),i&&bt(e),document.title=`${e.type} ${e.profile.name} · 人格星图`,A()}function Mt(){Ft.innerHTML=et.map(e=>{const t=W[e],i=ae[le(e)];return`
      <div
        class="type-tile${e==="INFJ"?" is-featured":""}"
        style="--tile-rgb: ${i.rgb}"
      >
        <span class="code">${e}</span>
        <div class="glyph-row">
          <span class="name">${t.name}</span>
          ${ot(e,{size:60,points:4})}
        </div>
      </div>
    `}).join("")}function Jt(){const e=y("#starfield"),t=e.getContext("2d");if(!t)return;const i=window.matchMedia("(prefers-reduced-motion: reduce)").matches;let n=[],s=0,o=0;const r=()=>{const c=Math.min(window.devicePixelRatio||1,2);s=window.innerWidth,o=window.innerHeight,e.width=Math.round(s*c),e.height=Math.round(o*c),t.setTransform(c,0,0,c,0,0);const d=H(D("atlas-night-sky-2026"));n=Array.from({length:120},()=>({x:d()*s,y:d()*o,r:d()<.86?.55+d()*1.1:1.6+d()*1.8,phase:d()*Math.PI*2,speed:25e-5+d()*55e-5})),a(0)},a=c=>{t.clearRect(0,0,s,o);for(const d of n){const u=i?.7:.35+.45*(.5+.5*Math.sin(c*d.speed+d.phase));t.beginPath(),t.arc(d.x,d.y,d.r,0,Math.PI*2),t.fillStyle=`rgba(221, 231, 255, ${u.toFixed(3)})`,t.fill()}},l=c=>{a(c),window.requestAnimationFrame(l)};r(),window.addEventListener("resize",r,{passive:!0}),i||window.requestAnimationFrame(l)}function Lt(){const e=Array.from(document.querySelectorAll(".reveal"));if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){e.forEach(i=>i.classList.add("is-visible"));return}if(!("IntersectionObserver"in window)){e.forEach(i=>i.classList.add("is-visible"));return}const t=new IntersectionObserver(i=>{i.forEach(n=>{n.isIntersecting&&(n.target.classList.add("is-visible"),t.unobserve(n.target))})},{threshold:.12,rootMargin:"0px 0px -7% 0px"});e.forEach(i=>t.observe(i))}function Rt(){document.addEventListener("click",e=>{const i=e.target.closest("[data-action]");if(!i)return;const n=i.dataset.action;n==="home"&&(e.preventDefault(),(f==="test"||f==="tiebreak")&&J(),Ne()),n==="start"&&re(),n==="resume"&&ke(),n==="exit-test"&&Ke(),n==="prev"&&oe()}),$.addEventListener("click",ke),U.addEventListener("click",e=>{const t=e.target,i=t.closest("[data-value]");if(i){Ee(Number(i.dataset.value));return}const n=t.closest("[data-tiebreak]");n&&Pe(Number(n.dataset.tiebreak)===1?1:-1)}),P.addEventListener("click",async e=>{const i=e.target.closest("[data-action]");if(!i||!I)return;const n=i.dataset.action;if(n==="story-jump"){const s=P.querySelector("#personality-stories");s?.scrollIntoView({block:"start"}),s?.querySelector("summary")?.focus({preventScroll:!0});return}if(n==="poster"){const s=i,o=s.innerHTML;s.disabled=!0,s.textContent="正在生成…";try{await ht(I,{includeStories:P.querySelector("#poster-include-stories")?.checked??!1}),ne("海报已生成，正在下载")}catch{ne("海报生成失败，请稍后再试")}finally{s.disabled=!1,s.innerHTML=o}return}if(n==="copy-link"){const s=await Tt(St(I));ne(s?"结果链接已复制":"复制失败，请从地址栏复制链接");return}n==="restart"&&re()}),document.addEventListener("keydown",e=>{e.metaKey||e.ctrlKey||e.altKey||(f==="test"?/^[1-5]$/.test(e.key)?(e.preventDefault(),Ee(Number(e.key)-3)):e.key==="ArrowLeft"&&(e.preventDefault(),oe()):f==="tiebreak"&&(e.key==="1"||e.key==="2"?(e.preventDefault(),Pe(e.key==="1"?1:-1)):e.key==="ArrowLeft"&&(e.preventDefault(),oe())))}),window.addEventListener("hashchange",()=>{const e=Ce();e?M(e,{persist:!1,clearSavedProgress:!1}):f==="result"&&Ne()})}function Ot(){Mt(),Jt(),Lt(),Rt(),ye();const e=Ce();e?M(e,{persist:!1,clearSavedProgress:!1}):E("landing")}Ot();
