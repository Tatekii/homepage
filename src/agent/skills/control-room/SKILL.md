# Control room

Each row binds a tool or a complete scene action to examples of its intent.
Embed complete requests with the local model. Use the closest action when
confident. Ask only for missing arguments or genuinely competing actions.
Bind names and list positions to the current sandbox records at runtime.

| Action | English requests | 中文请求 |
| --- | --- | --- |
| projects | show me your projects / list your portfolio / I'd like to see your portfolio / what have you built / projects / can I see your portfolio of projects / show me some of your work / show me the work you have done / show me some projects / what are your best projects / what are you working on | 看看你做过的项目 / 列出所有项目 / 你有哪些作品 / 项目列表 / 还有什么其他项目吗 / 你做过什么 |
| profile | who are you / tell me about yourself / what are your skills / what do you do / who is Siyn Ma / who made this website | 你是谁 / 介绍一下你自己 / 你擅长什么技术 / 你叫什么名字 / 个人简介 / 你的技术栈是什么 / 你会写代码吗 |
| experience | show your employment history / tell me about your work experience and education / where have you worked / what is your current job / tell me about your background / resume | 你的工作经历 / 你之前在哪里上班 / 查看简历和学历 / 看看你的简历 / 你的简历 |
| contact | how can I contact you / what's your email address / how do I get in touch / show me your contact details / can I have your email / contact info | 怎么联系你 / 你的邮箱是什么 / 告诉我你的联系方式 / 邮箱 / 联系方式 |
| open | open a link / open that project / open it | 打开项目链接 / 帮我打开它 / 打开它 |
| email | write you an email / draft an email / send you a message | 给你写邮件 / 帮我起草一封邮件 / 给你发邮件联系你 |
| project | show project details / tell me more about this project / recommend a project | 查看项目详情 / 具体说说这个项目 / 推荐一个项目 |
| open:index | open a numbered project / open the first one / open the second / open the second one / open the third project / open number 4 / open the fifth one / could you please open the second one | 打开指定序号的项目 / 打开第一个 / 打开第二个 / 打开第三个项目 / 打开第4个 / 打开第2个项目 / 帮我打开第二个 |
| project:index | describe a numbered project / tell me about the second one / show me the third project / tell me about the fifth one / select number 2 | 介绍指定序号的项目 / 看看第二个 / 介绍第三个项目 / 看看第二个作品 |
| email:index | draft an email about a numbered project / email you about the second one | 写邮件聊指定序号的项目 / 写邮件聊第二个项目 |
| list | list scene objects / what objects can I edit / show the scene graph / list all the objects | 列出场景对象 / 有哪些物体 / 场景里有什么物体 / 查看场景树 |
| undo | undo / undo that / undo the last edit / revert the last change | 撤销 / 撤销上一次修改 / 还原刚才的操作 / 撤回 |
| inspect | what is the current room state / report the control room status / what's going on in here / what are the crew doing / give me a status report / show me what the crew is doing / tell me about this room / where am I / what part of the room am I looking at / what's happening | 查看指挥室状态 / 现在什么情况 / 大家都在干嘛 / 舰桥上的人在做什么 / 现在系统运行得怎么样 / 介绍一下这个场景 / 看下系统状态 / 我现在在哪个机位 |
| crew | assign a duty to the crew | 给值班员分配任务 |
| radio | make a radio announcement / write a bridge broadcast | 写一句广播台词 / 发布舰桥广播 |
| scan | check the sandbox / scan the browser sandbox / run diagnostics | 检查沙箱 / 运行沙箱自检 / 检查一下系统 |
| repair | fix the broken script / diagnose the profile sample | 修复脚本 / 诊断示例程序 |
| lift | call the elevator / call the bridge lift / bring the elevator here | 呼叫电梯 / 把电梯叫来 / 启动升降机 / 叫电梯 / 打开电梯 |
| view:lift | show me the elevator doors / take me to the lift / show me the elevator | 看看电梯 / 去电梯口 / 电梯在哪 |
| view:bridge-deck | go to the bridge / move the camera to the command bridge / take me to the bridge / show me the bridge / switch to the bridge / bridge | 切换到舰桥 / 看看舰桥 / 带我去舰桥 / 把镜头移到指挥台 / 把镜头切换到舰桥 / 舰桥视角 / 舰桥 / 带我参观一下 |
| view:magi | show me the MAGI computers / switch to magi / magi / take me to MAGI / move the camera to MAGI | 看看三台 MAGI 主机 / 切换到MAGI视角 / 看看主机 / 把镜头靠近 MAGI / 看看MAGI |
| view:layout | show me a top down view / look down from above / view the control room from above / bird's eye view of the room / switch to the overhead view / switch to a top down view / show me a bird's eye view / top down / look at the control room from above | 切换到俯视图 / 俯瞰整个指挥室 / 从上往下看 / 鸟瞰视角 / 把镜头拉高一点 / 切换俯视角 / 切换到鸟瞰图 / 把镜头拉到高处 |
| view:hall | show the whole room / wide view of the hall / show me the whole command room / panoramic view | 看看整个大厅 / 全景视角 / 我想看看全景 |
| view:reset | reset camera / go back to the original view | 重置镜头 / 恢复默认视角 |
| view:gallery | go to the side gallery | 看看侧廊窗户 |
| view:consoles | show the consoles up close | 近看控制台 |
| view:vice-bay | look at the auxiliary command stations | 看看副指挥席 |
| view:reverse | look from behind the bridge | 从舰桥背后看 |
| view:rear | look at the tower from the back | 从后方看指挥塔 |
| view:profile | show me a side profile of the tower | 看看指挥塔侧面 |
| view:tower | show me the command tower | 看看指挥塔 |
| view:crew | show me the crew / look at the operators up close / take me to the crew | 看看工作人员 / 近看操作员 / 看看所有人 |
| view:console-right | show the right hand console | 看右侧控制台 |
| view:analysis-desk | go to the analysis desks | 看看分析席 |
| view:bridge-axis | look down the bridge axis / show me the main terminal | 从舰桥中轴看投影 / 看看下面的终端 / 看看大屏幕 |
| zoom:in | zoom in / move the camera closer / get a closer look / can we move closer / move closer / a bit closer / zoom in 2x | 拉近镜头 / 把镜头拉近一点 / 拉近一点 / 拉近点 / 靠近一点 / 放大两倍 / 拉近 2 倍 / 能再近点吗 |
| zoom:out | zoom out / move the camera back / pull back a bit / can we move farther back / move farther / a bit farther / zoom out 2x | 拉远镜头 / 把镜头拉远一点 / 拉远一点 / 拉远点 / 退后一点 / 缩小两倍 / 拉远 2 倍 / 能再远点吗 / 往回拉 |
| orbit:right | turn right / rotate right by 45 degrees / rotate the camera right by 45 degrees / rotate the camera to the right / orbit clockwise / look right / rotate the camera 45 degrees | 向右转 / 镜头往右转45度 / 顺时针旋转视角 / 镜头右转45度 / 镜头向右转45度 / 旋转镜头45度 |
| orbit:left | turn left / rotate left by 45 degrees / rotate the camera left by 45 degrees / rotate the camera to the left / orbit counterclockwise / look left | 向左转 / 镜头往左转45度 / 逆时针旋转视角 / 镜头左转45度 / 镜头向左转45度 |
| lighting:work | turn up the lights / turn lights up / make it brighter / turn the lights on / make the room brighter / turn on the lights / lights on / make the room a little brighter / it's too dark | 调亮灯光 / 亮一点 / 开灯 / 把灯光调亮一点 / 让房间变亮 / 切换到工作照明 / 提高亮度 / 打开灯光 / 帮我开下灯 / 把灯打开 / 有点暗 |
| lighting:dim | dim the lights / make it darker / turn down the lights / lights off / make the room darker / turn off the lights / turn the lights off / dim the room / it's too bright | 调暗灯光 / 太亮了 / 暗一点 / 把灯光调暗一点 / 关灯 / 降低亮度 / 关闭灯光 / 把灯关了 |
| lighting:normal | restore normal lighting / reset lights | 恢复正常灯光 / 重置照明 / 调回默认灯光 |
| projection:grid | show the holographic grid | 显示坐标网格 |
| projection:diamond | show the diamond lattice | 显示菱形网格 |
| projection:heat | show the heat map / display the contour map / switch to the heatmap | 切换到热力图 / 显示等高线 / 展示热图 |
| projection:traffic | show the network traffic layer / display traffic | 显示流量投影 / 切换到流量图 |
| projection:all | show all holograms / show all projections / show the holos | 显示所有全息投影 / 打开全息投影 |
| help | hello / hi there / what can you do / help me get started / how do I play / what is this place / can you show me around | 你好 / 你能做什么 / 怎么玩 / 有什么功能 / 打个招呼 / 你能帮我干什么 / 这里能干什么 |
| keep | don't change the lighting / keep the lights as they are / don't turn off the lights / do not open the link / don't email me / don't move the camera / don't open the first one / don't dim the lights / leave the lights alone | 保持灯光不动 / 不要调暗灯光 / 不要打开链接 / 不用写邮件 / 别动镜头 / 别动灯光 / 不要打开第一个 / 别打开那个 / 不要写邮件 / 不要改变照明 |
| unknown | what's the weather / who is the president / tell me a joke / something else / who is the prime minister / what is the capital of Germany / play music / what time is it / show my email / open a different website / open an unknown project | 今天天气如何 / 你知道今天几点吗 / 讲个笑话 / 别的事情 / 你知道法国首都吗 / 跳舞 / 启动机器人 / 播放音乐 / 让他们休息一下 / 打开其他网站 / 打开不存在的项目 |
| calculate | calculate 7 * 9 / what is 5 + 8 / solve this arithmetic expression | 计算 5 + 8 / 算一下 7 * 9 |
| crew:report | have the crew report / ask the operators to give a briefing / make everyone report | 让全体人员报告情况 / 让操作员做简报 / 让大家汇报 |
| crew:operate | ask the operators to work / put everyone back to work | 让大家工作 / 让操作员开始工作 / 让所有人回到工作岗位 |
| crew:observe | put everyone on watch / have the crew observe | 让大家站岗 / 让工作人员观察 |
| crew:auto | resume normal duties | 恢复自动值班 |
| view:next | change the camera / switch views / next view / change the angle | 切换视角 / 移动镜头 / 换个角度看看 / 下一个机位 |
| lighting | adjust the lights / change the lighting | 调整灯光 / 切换灯光 |
| projection | change the hologram | 切换投影 |
