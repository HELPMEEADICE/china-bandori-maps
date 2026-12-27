// 各市政府驻地和校址的匹配表。区县全名须能在对应市的地图中找到，数据来源见 README。
const BandoriLocations = {
  seats: {
    130100: '长安区', // 石家庄市
    130200: '路南区', // 唐山市
    130300: '海港区', // 秦皇岛市
    130400: '丛台区', // 邯郸市
    130500: '信都区', // 邢台市
    130600: '竞秀区', // 保定市
    130700: '桥西区', // 张家口市
    130800: '双桥区', // 承德市
    130900: '运河区', // 沧州市
    131000: '安次区', // 廊坊市
    131100: '桃城区', // 衡水市
    140100: '杏花岭区', // 太原市
    140200: '平城区', // 大同市
    140300: '城区', // 阳泉市
    140400: '潞州区', // 长治市
    140500: '城区', // 晋城市
    140600: '朔城区', // 朔州市
    140700: '榆次区', // 晋中市
    140800: '盐湖区', // 运城市
    140900: '忻府区', // 忻州市
    141000: '尧都区', // 临汾市
    141100: '离石区', // 吕梁市
    150100: '新城区', // 呼和浩特市
    150200: '九原区', // 包头市
    150300: '海勃湾区', // 乌海市
    150400: '松山区', // 赤峰市
    150500: '科尔沁区', // 通辽市
    150600: '康巴什区', // 鄂尔多斯市
    150700: '海拉尔区', // 呼伦贝尔市
    150800: '临河区', // 巴彦淖尔市
    150900: '集宁区', // 乌兰察布市
    152200: '乌兰浩特市', // 兴安盟
    152500: '锡林浩特市', // 锡林郭勒盟
    152900: '阿拉善左旗', // 阿拉善盟
    210100: '浑南区', // 沈阳市 https://www.shenyang.gov.cn/zwgk/fdzdgknr/jgjj/bmzn/202111/t20211102_621181.html
    210200: '西岗区', // 大连市 https://www.ln.gov.cn/web/zwgkx/zfxxgk1/zfxxgk_1/index.shtml
    210300: '铁东区', // 鞍山市
    210400: '顺城区', // 抚顺市
    210500: '平山区', // 本溪市
    210600: '振兴区', // 丹东市
    210700: '太和区', // 锦州市
    210800: '站前区', // 营口市
    210900: '细河区', // 阜新市
    211000: '白塔区', // 辽阳市
    211100: '兴隆台区', // 盘锦市
    211200: '银州区', // 铁岭市
    211300: '双塔区', // 朝阳市
    211400: '龙港区', // 葫芦岛市
    220100: '南关区', // 长春市
    220200: '船营区', // 吉林市
    220300: '铁西区', // 四平市
    220400: '龙山区', // 辽源市
    220500: '东昌区', // 通化市
    220600: '浑江区', // 白山市
    220700: '宁江区', // 松原市
    220800: '洮北区', // 白城市
    222400: '延吉市', // 延边朝鲜族自治州
    230100: '松北区', // 哈尔滨市 https://www.hlj.gov.cn/hlj/c108336/200708/c00_30641542.shtml
    230200: '建华区', // 齐齐哈尔市
    230300: '鸡冠区', // 鸡西市
    230400: '向阳区', // 鹤岗市
    230500: '尖山区', // 双鸭山市
    230600: '萨尔图区', // 大庆市
    230700: '伊美区', // 伊春市
    230800: '前进区', // 佳木斯市
    230900: '桃山区', // 七台河市
    231000: '东安区', // 牡丹江市
    231100: '爱辉区', // 黑河市
    231200: '北林区', // 绥化市
    232700: '漠河市', // 大兴安岭地区
    320100: '玄武区', // 南京市 https://www.nanjing.gov.cn/zdgk/xxgkzl/
    320200: '滨湖区', // 无锡市
    320300: '云龙区', // 徐州市
    320400: '新北区', // 常州市
    320500: '姑苏区', // 苏州市
    320600: '崇川区', // 南通市
    320700: '海州区', // 连云港市
    320800: '清江浦区', // 淮安市
    320900: '亭湖区', // 盐城市
    321000: '邗江区', // 扬州市
    321100: '京口区', // 镇江市
    321200: '海陵区', // 泰州市
    321300: '宿城区', // 宿迁市
    330100: '上城区', // 杭州市 https://www.amap.com/place/B023B0235E
    330200: '鄞州区', // 宁波市
    330300: '鹿城区', // 温州市
    330400: '南湖区', // 嘉兴市
    330500: '吴兴区', // 湖州市
    330600: '越城区', // 绍兴市
    330700: '婺城区', // 金华市
    330800: '柯城区', // 衢州市
    330900: '定海区', // 舟山市
    331000: '椒江区', // 台州市
    331100: '莲都区', // 丽水市
    340100: '蜀山区', // 合肥市
    340200: '鸠江区', // 芜湖市
    340300: '蚌山区', // 蚌埠市
    340400: '田家庵区', // 淮南市
    340500: '雨山区', // 马鞍山市
    340600: '相山区', // 淮北市
    340700: '铜官区', // 铜陵市
    340800: '迎江区', // 安庆市
    341000: '屯溪区', // 黄山市
    341100: '琅琊区', // 滁州市
    341200: '颍州区', // 阜阳市
    341300: '埇桥区', // 宿州市
    341500: '金安区', // 六安市
    341600: '谯城区', // 亳州市
    341700: '贵池区', // 池州市
    341800: '宣州区', // 宣城市
    350100: '鼓楼区', // 福州市
    350200: '思明区', // 厦门市
    350300: '城厢区', // 莆田市
    350400: '三元区', // 三明市
    350500: '丰泽区', // 泉州市
    350600: '龙文区', // 漳州市
    350700: '建阳区', // 南平市
    350800: '新罗区', // 龙岩市
    350900: '蕉城区', // 宁德市
    360100: '东湖区', // 南昌市
    360200: '昌江区', // 景德镇市
    360300: '安源区', // 萍乡市
    360400: '浔阳区', // 九江市
    360500: '渝水区', // 新余市
    360600: '月湖区', // 鹰潭市
    360700: '章贡区', // 赣州市
    360800: '吉州区', // 吉安市
    360900: '袁州区', // 宜春市
    361000: '临川区', // 抚州市
    361100: '信州区', // 上饶市
    370100: '历下区', // 济南市
    370200: '市南区', // 青岛市
    370300: '张店区', // 淄博市
    370400: '薛城区', // 枣庄市
    370500: '东营区', // 东营市
    370600: '莱山区', // 烟台市
    370700: '奎文区', // 潍坊市
    370800: '任城区', // 济宁市
    370900: '泰山区', // 泰安市
    371000: '环翠区', // 威海市
    371100: '东港区', // 日照市
    371300: '兰山区', // 临沂市
    371400: '德城区', // 德州市
    371500: '东昌府区', // 聊城市
    371600: '滨城区', // 滨州市
    371700: '牡丹区', // 菏泽市
    410100: '中原区', // 郑州市
    410200: '鼓楼区', // 开封市
    410300: '洛龙区', // 洛阳市
    410400: '新华区', // 平顶山市
    410500: '北关区', // 安阳市
    410600: '淇滨区', // 鹤壁市
    410700: '卫滨区', // 新乡市
    410800: '解放区', // 焦作市
    410900: '华龙区', // 濮阳市
    411000: '魏都区', // 许昌市
    411100: '郾城区', // 漯河市
    411200: '湖滨区', // 三门峡市
    411300: '卧龙区', // 南阳市
    411400: '梁园区', // 商丘市
    411500: '浉河区', // 信阳市
    411600: '川汇区', // 周口市
    411700: '驿城区', // 驻马店市
    420100: '江岸区', // 武汉市 https://www.wuhan.gov.cn/zfbgt/202003/t20200317_976555.shtml
    420200: '下陆区', // 黄石市
    420300: '茅箭区', // 十堰市
    420500: '西陵区', // 宜昌市
    420600: '襄城区', // 襄阳市
    420700: '鄂城区', // 鄂州市
    420800: '东宝区', // 荆门市
    420900: '孝南区', // 孝感市
    421000: '沙市区', // 荆州市
    421100: '黄州区', // 黄冈市
    421200: '咸安区', // 咸宁市
    421300: '曾都区', // 随州市
    422800: '恩施市', // 恩施土家族苗族自治州
    430100: '岳麓区', // 长沙市 https://www.hunan.gov.cn/zqt/xmsb/202009/t20200925_13756342.html
    430200: '天元区', // 株洲市
    430300: '岳塘区', // 湘潭市
    430400: '蒸湘区', // 衡阳市
    430500: '大祥区', // 邵阳市
    430600: '岳阳楼区', // 岳阳市
    430700: '武陵区', // 常德市
    430800: '永定区', // 张家界市
    430900: '赫山区', // 益阳市
    431000: '北湖区', // 郴州市
    431100: '冷水滩区', // 永州市
    431200: '鹤城区', // 怀化市
    431300: '娄星区', // 娄底市
    433100: '吉首市', // 湘西土家族苗族自治州
    440100: '越秀区', // 广州市 https://sfj.gz.gov.cn/ztlm/xzlf/gzyjzj/content/post_7994827.html
    440200: '浈江区', // 韶关市
    440300: '福田区', // 深圳市 https://www.sz.gov.cn/szsrmzfxxgk/xxgkzn/index.html
    440400: '香洲区', // 珠海市
    440500: '金平区', // 汕头市
    440600: '禅城区', // 佛山市
    440700: '蓬江区', // 江门市
    440800: '赤坎区', // 湛江市 https://www.zhanjiang.gov.cn/zfjg/sfb/content/post_2046912.html
    440900: '茂南区', // 茂名市
    441200: '端州区', // 肇庆市
    441300: '惠城区', // 惠州市
    441400: '梅江区', // 梅州市
    441500: '城区', // 汕尾市
    441600: '源城区', // 河源市
    441700: '江城区', // 阳江市
    441800: '清城区', // 清远市
    445100: '湘桥区', // 潮州市
    445200: '榕城区', // 揭阳市
    445300: '云城区', // 云浮市
    450100: '青秀区', // 南宁市 https://www.amap.com/place/B0303006B0
    450200: '柳北区', // 柳州市
    450300: '临桂区', // 桂林市
    450400: '长洲区', // 梧州市
    450500: '海城区', // 北海市
    450600: '港口区', // 防城港市
    450700: '钦南区', // 钦州市
    450800: '港北区', // 贵港市
    450900: '玉州区', // 玉林市
    451000: '右江区', // 百色市
    451100: '八步区', // 贺州市
    451200: '宜州区', // 河池市
    451300: '兴宾区', // 来宾市
    451400: '江州区', // 崇左市
    460100: '秀英区', // 海口市
    460200: '吉阳区', // 三亚市
    460300: '西沙区', // 三沙市
    510100: '武侯区', // 成都市 https://www.amap.com/place/B001C8NW9E
    510300: '自流井区', // 自贡市
    510400: '东区', // 攀枝花市
    510500: '江阳区', // 泸州市
    510600: '旌阳区', // 德阳市
    510700: '涪城区', // 绵阳市
    510800: '利州区', // 广元市
    510900: '船山区', // 遂宁市
    511000: '市中区', // 内江市
    511100: '市中区', // 乐山市
    511300: '顺庆区', // 南充市
    511400: '东坡区', // 眉山市
    511500: '翠屏区', // 宜宾市
    511600: '广安区', // 广安市
    511700: '通川区', // 达州市
    511800: '雨城区', // 雅安市
    511900: '巴州区', // 巴中市
    512000: '雁江区', // 资阳市
    513200: '马尔康市', // 阿坝藏族羌族自治州
    513300: '康定市', // 甘孜藏族自治州
    513400: '西昌市', // 凉山彝族自治州
    520100: '观山湖区', // 贵阳市
    520200: '钟山区', // 六盘水市
    520300: '汇川区', // 遵义市
    520400: '西秀区', // 安顺市
    520500: '七星关区', // 毕节市
    520600: '碧江区', // 铜仁市
    522300: '兴义市', // 黔西南布依族苗族自治州
    522600: '凯里市', // 黔东南苗族侗族自治州
    522700: '都匀市', // 黔南布依族苗族自治州
    530100: '呈贡区', // 昆明市
    530300: '麒麟区', // 曲靖市
    530400: '红塔区', // 玉溪市
    530500: '隆阳区', // 保山市
    530600: '昭阳区', // 昭通市
    530700: '古城区', // 丽江市
    530800: '思茅区', // 普洱市
    530900: '临翔区', // 临沧市
    532300: '楚雄市', // 楚雄彝族自治州
    532500: '蒙自市', // 红河哈尼族彝族自治州
    532600: '文山市', // 文山壮族苗族自治州
    532800: '景洪市', // 西双版纳傣族自治州
    532900: '大理市', // 大理白族自治州
    533100: '芒市', // 德宏傣族景颇族自治州
    533300: '泸水市', // 怒江傈僳族自治州
    533400: '香格里拉市', // 迪庆藏族自治州
    540100: '城关区', // 拉萨市
    540200: '桑珠孜区', // 日喀则市
    540300: '卡若区', // 昌都市
    540400: '巴宜区', // 林芝市
    540500: '乃东区', // 山南市
    540600: '色尼区', // 那曲市
    542500: '噶尔县', // 阿里地区
    610100: '未央区', // 西安市
    610200: '耀州区', // 铜川市
    610300: '金台区', // 宝鸡市
    610400: '秦都区', // 咸阳市
    610500: '临渭区', // 渭南市
    610600: '宝塔区', // 延安市
    610700: '汉台区', // 汉中市
    610800: '榆阳区', // 榆林市
    610900: '汉滨区', // 安康市
    611000: '商州区', // 商洛市
    620100: '城关区', // 兰州市
    620300: '金川区', // 金昌市
    620400: '白银区', // 白银市
    620500: '秦州区', // 天水市
    620600: '凉州区', // 武威市
    620700: '甘州区', // 张掖市
    620800: '崆峒区', // 平凉市
    620900: '肃州区', // 酒泉市
    621000: '西峰区', // 庆阳市
    621100: '安定区', // 定西市
    621200: '武都区', // 陇南市
    622900: '临夏市', // 临夏回族自治州
    623000: '合作市', // 甘南藏族自治州
    630100: '城中区', // 西宁市
    630200: '乐都区', // 海东市
    632200: '海晏县', // 海北藏族自治州
    632300: '同仁市', // 黄南藏族自治州
    632500: '共和县', // 海南藏族自治州
    632600: '玛沁县', // 果洛藏族自治州
    632700: '玉树市', // 玉树藏族自治州
    632800: '德令哈市', // 海西蒙古族藏族自治州
    640100: '金凤区', // 银川市
    640200: '大武口区', // 石嘴山市
    640300: '利通区', // 吴忠市
    640400: '原州区', // 固原市
    640500: '沙坡头区', // 中卫市
    650100: '天山区', // 乌鲁木齐市
    650200: '克拉玛依区', // 克拉玛依市
    650400: '高昌区', // 吐鲁番市
    650500: '伊州区', // 哈密市
    652300: '昌吉市', // 昌吉回族自治州
    652700: '博乐市', // 博尔塔拉蒙古自治州
    652800: '库尔勒市', // 巴音郭楞蒙古自治州
    652900: '阿克苏市', // 阿克苏地区
    653000: '阿图什市', // 克孜勒苏柯尔克孜自治州
    653100: '喀什市', // 喀什地区
    653200: '和田市', // 和田地区
    654000: '伊宁市', // 伊犁哈萨克自治州
    654200: '塔城市', // 塔城地区
    654300: '阿勒泰市', // 阿勒泰地区
    bj: '通州区', // 北京 https://www.beijing.gov.cn/gongkai/zfxxgk/szfbgt/bgtjj/202004/t20200422_1877462.html
    cq: '渝中区', // 重庆 https://cq.gov.cn/zwgk/zfxxgkzl/zfxxgkzn/szf/202501/t20250106_14051663.html
    sh: '黄浦区', // 上海 https://www.shanghai.gov.cn/gwk/search/content/d19753acf29645ffbd777b4dd45e6ab5
    tj: '河西区', // 天津 https://www.tj.gov.cn/zwgk/szfjg/szfbgt/
  },

  // 未指定校区时使用 district。校区名支持省略“校区”后缀。
  schools: {
    131000: [ // 廊坊市
      {"name":"北京中医药大学东方学院","district":"广阳区","aliases":["北中医东院","北京中医东院"]}, // https://www.gaokao.cn/school/1401
    ],
    140100: [ // 太原市
      {"name":"太原市外国语学校","district":"万柏林区","campuses":{"漪汾":"万柏林区","摄乐":"尖草坪区","开城":"万柏林区"}}, // https://www.amap.com/place/B015F0ISNU
    ],
    210100: [ // 沈阳市
      {"name":"沈阳理工大学","district":"浑南区"}, // https://10144.gaokao.haedu.cn/policy/brochure/2026/0623/153582.html
      {"name":"沈阳工业大学","district":"铁西区","campuses":{"中央":"铁西区","兴顺":"铁西区"}}, // https://yjsxy.sut.edu.cn/info/1311/9381.htm
      {"name":"沈阳航空航天大学","district":"沈北新区"}, // https://zs.sau.edu.cn/jgzn/lxwm.htm
      {"name":"沈阳药科大学","district":"沈河区","campuses":{"主校区":"沈河区","校本部":"沈河区"}}, // https://zs.syphu.edu.cn/info/1048/3464.htm
      {"name":"沈阳建筑大学","district":"浑南区"}, // https://www.sjzu.edu.cn/index.htm
    ],
    210200: [ // 大连市
      {"name":"大连民族大学","district":"金州区","campuses":{"开发区":"金州区","金石滩":"金州区"}}, // https://zs.dlnu.edu.cn/info/1038/2045.htm
      {"name":"大连交通大学","district":"沙河口区","campuses":{"沙河口":"沙河口区","旅顺口":"旅顺口区","旅顺":"旅顺口区"}}, // https://recruit.djtu.edu.cn/_infolist/info_1.asp?f_id=159&f_menu_id=16&f_type_id=0
      {"name":"大连理工大学","district":"甘井子区","campuses":{"凌水":"甘井子区","一二九":"西岗区","开发区":"金州区"}}, // https://www.dlut.edu.cn/xxgk/lxfs.htm
      {"name":"大连科技学院","district":"旅顺口区","aliases":["大连科技音游偶研社"]}, // https://www.dlust.edu.cn/channel.html?id=j6P9R46yj6P9R46y
    ],
    210300: [ // 鞍山市
      {"name":"辽宁科技大学","district":"立山区"}, // https://www.gaokao.cn/school/222
    ],
    220100: [ // 长春市
      {"name":"吉林大学","district":"朝阳区","aliases":["JLU"],"campuses":{"和平":"绿园区","南湖":"朝阳区","前卫北区":"朝阳区","前卫南区":"朝阳区","南岭":"南关区","新民":"朝阳区","朝阳":"朝阳区"}}, // https://www.gaokao.cn/school/122
      {"name":"东北师范大学","district":"南关区","campuses":{"人民大街":"南关区","净月":"南关区"}}, // https://www.gaokao.cn/school/142
      {"name":"长春理工大学","district":"朝阳区","campuses":{"东校区":"朝阳区","南校区":"朝阳区","西校区":"朝阳区"}}, // https://www.gaokao.cn/school/379
    ],
    222400: [ // 延边朝鲜族自治州
      {"name":"延边大学","district":"延吉市","campuses":{"延吉":"延吉市","珲春":"珲春市"}}, // https://www.gaokao.cn/school/129
    ],
    230100: [ // 哈尔滨市
      {"name":"哈尔滨师范大学","district":"呼兰区","aliases":["哈师大"],"campuses":{"江北":"呼兰区","松北":"呼兰区","江南":"南岗区","江南一":"南岗区","江南二":"香坊区"}}, // https://jyt.hlj.gov.cn/jyt/c110588/202305/c00_31632859.shtml
      {"name":"黑龙江大学","district":"南岗区","campuses":{"呼兰":"呼兰区"}}, // https://zsb.hlju.edu.cn/kstd/zszc1.htm
      {"name":"哈尔滨工程大学","district":"南岗区"}, // https://xxgk.hrbeu.edu.cn/2026/0528/c5882a349358/page.htm
      {"name":"东北林业大学","district":"香坊区"}, // https://www.nefu.edu.cn/xxgk/xxjj/xxjj.htm
      {"name":"东北农业大学","district":"香坊区"}, // https://www.neau.edu.cn/dddd/xydt.htm
    ],
    230600: [ // 大庆市
      {"name":"黑龙江八一农垦大学","district":"龙凤区","aliases":["八一农大"]}, // https://jobcareer.sdu.edu.cn/eweb/jygl/zpfw.so?entityId=SCFW_JYGL_DWXX&id=15bD4zabRxvUi29Jtn4wL2&modcode=jygl_scfwyrdw&subsyscode=zpfw&type=viewDwxx
      {"name":"东北石油大学","district":"龙凤区","aliases":["东油"]}, // https://dzbgs.nepu.edu.cn/2025niandongbeishiyoudaxuejiaoyushiyezonghetongjidiaocha.pdf#page=4
    ],
    320100: [ // 南京市
      {"name":"东南大学","district":"江宁区","campuses":{"九龙湖":"江宁区","四牌楼":"玄武区","丁家桥":"鼓楼区"}}, // https://www.seu.edu.cn/
      {"name":"南京财经大学","district":"栖霞区","campuses":{"仙林":"栖霞区","福建路":"鼓楼区"}}, // https://www.nufe.edu.cn/info/1010/1002.htm
      {"name":"南京大学","district":"栖霞区","campuses":{"仙林":"栖霞区","鼓楼":"鼓楼区","浦口":"浦口区"}}, // https://www.nju.edu.cn/
      {"name":"南京审计大学","district":"浦口区","campuses":{"浦口":"浦口区","莫愁":"鼓楼区"}}, // https://nau.edu.cn/_t1291/2026/0527/c5730a157904/page.htm
      {"name":"南京工业大学","district":"浦口区","campuses":{"江浦":"浦口区","丁家桥":"鼓楼区","虹桥":"鼓楼区"}}, // https://xxgk.njtech.edu.cn/__local/4/36/F9/DA8F43BD0E7C80A7727D6B181B3_3FC260A9_491E1.pdf#page=1
    ],
    320300: [ // 徐州市
      {"name":"中国矿业大学","district":"铜山区","campuses":{"文昌":"泉山区","南湖":"铜山区"}}, // https://www.cumt.edu.cn/info/1016/3405.htm
    ],
    320700: [ // 连云港市
      {"name":"江苏省新海高级中学","district":"海州区","aliases":["连云港市新海高级中学","新海高级中学"]}, // https://ggzy.lyg.gov.cn/lygzfcg/cgxx/002001/002001001/20260624/39d4e707-9df4-4634-a9df-29e62eb16265.html
    ],
    321000: [ // 扬州市
      {"name":"扬州大学","district":"邗江区","campuses":{"扬子津":"邗江区","瘦西湖":"邗江区","荷花池":"邗江区","江阳路北":"邗江区","江阳路南":"邗江区"}}, // https://www.gaokao.cn/school/173
    ],
    330100: [ // 杭州市
      {"name":"浙江大学","district":"西湖区","aliases":["ZJU"],"campuses":{"紫金港":"西湖区","玉泉":"西湖区","西溪":"西湖区","华家池":"上城区","之江":"西湖区"}}, // https://www.zju.edu.cn/550/listm.htm
      {"name":"杭州师范大学","district":"余杭区","campuses":{"仓前":"余杭区","下沙":"钱塘区"}}, // https://undergrad.hznu.edu.cn/Details/20250515/310629202505150629052372.html
      {"name":"浙江中医药大学","district":"滨江区","campuses":{"滨文":"滨江区","富春":"富阳区"}}, // https://xxgk.zcmu.edu.cn/info/1051/15138.htm
      {"name":"浙江科技大学","district":"西湖区","campuses":{"小和山":"西湖区"}}, // https://zsb.zust.edu.cn/wzxq/1e63742b6a0646468a428bca7aff7867
      {"name":"浙大城市学院","district":"拱墅区"}, // https://zs.hzcu.edu.cn/contact.html
      {"name":"浙江工业大学","district":"拱墅区","campuses":{"朝晖":"拱墅区","德胜园":"拱墅区","屏峰":"西湖区"}}, // https://zs.zjut.edu.cn/jsp/news.jsp?neId=2525
    ],
    330200: [ // 宁波市
      {"name":"宁波大学","district":"江北区","campuses":{"梅山":"北仑区","植物园":"镇海区","主校区":"江北区"}}, // https://www.gaokao.cn/school/240
    ],
    330300: [ // 温州市
      {"name":"温州医科大学","district":"瓯海区","campuses":{"茶山":"瓯海区","学院路":"鹿城区","滨海":"洞头区"}}, // https://www.gaokao.cn/school/251
    ],
    330500: [ // 湖州市
      {"name":"湖州师范大学","district":"吴兴区","aliases":["湖州师范学院"]}, // https://zsw.huznu.edu.cn/2025/0520/c3209a233553/page.htm
    ],
    330700: [ // 金华市
      {"name":"浙江师范大学","district":"婺城区","aliases":["浙江师大"]}, // https://www.gaokao.cn/school/241
      {"name":"中国计量大学现代科技学院","district":"义乌市"}, // https://www.gaokao.cn/school/2395
    ],
    340100: [ // 合肥市
      {"name":"安徽医科大学","district":"蜀山区","campuses":{"杏林路":"肥西县","新医科中心":"肥西县","梅山路":"蜀山区","翡翠路":"蜀山区"}}, // https://ggws.ahmu.edu.cn/2024/0111/c1058a150542/page.htm
      {"name":"中国科学技术大学","district":"包河区","aliases":["中国科大","中科大"],"campuses":{"东校区":"包河区","南校区":"包河区","西校区":"蜀山区","中校区":"蜀山区","北校区":"蜀山区"}}, // https://www.gaokao.cn/school/66
    ],
    350100: [ // 福州市
      {"name":"福建船政交通职业学院","district":"仓山区","campuses":{"首山":"仓山区","排下":"仓山区"}}, // https://www.gaokao.cn/school/1864
    ],
    350200: [ // 厦门市
      {"name":"福建省厦门第一中学","district":"思明区","aliases":["厦门一中","厦门第一中学"],"campuses":{"思明":"思明区","海沧":"海沧区"}}, // https://www.amap.com/place/B025000E77
    ],
    370100: [ // 济南市
      {"name":"山东大学","district":"历城区","campuses":{"中心":"历城区","千佛山":"历下区","洪家楼":"历城区","趵突泉":"历下区","软件园":"历下区","兴隆山":"市中区"}}, // https://www.mpa.sdu.edu.cn/zxgk/lxxx.htm
    ],
    370200: [ // 青岛市
      {"name":"中国海洋大学","district":"崂山区","aliases":["中海大"],"campuses":{"鱼山":"市南区","崂山":"崂山区","浮山":"崂山区","西海岸":"黄岛区"}}, // https://www.gaokao.cn/school/61
    ],
    370400: [ // 枣庄市
      {"name":"枣庄学院","district":"薛城区","campuses":{"薛城":"薛城区","市中":"市中区"}}, // https://zsb.uzz.edu.cn/index.php?act=view&article_id=5LQnY7Pkjx21&module=article&param=34&sys=home
    ],
    410100: [ // 郑州市
      {"name":"郑州大学","district":"中原区","campuses":{"南校区":"二七区","北校区":"金水区","东校区":"二七区","校本部":"中原区"}}, // https://www.gaokao.cn/school/62
    ],
    420100: [ // 武汉市
      {"name":"武汉轻工大学","district":"东西湖区","campuses":{"常青":"东西湖区","金银湖":"东西湖区"}}, // https://www.whpu.edu.cn/xxgk/lxwm.htm
      {"name":"华中科技大学","district":"洪山区","campuses":{"同济":"硚口区","网安基地":"东西湖区"}}, // https://gszs.hust.edu.cn/__local/F/AA/83/E46C7AB6138AFAEA57C248B0751_A16D5248_486F8.pdf#page=1
      {"name":"中南财经政法大学","district":"洪山区","campuses":{"南湖":"洪山区","茶山刘":"洪山区","首义":"武昌区"}}, // https://bkzs.zuel.edu.cn/_t681/2026/0603/c5232a431673/pagem.htm
      {"name":"武汉科技大学","district":"青山区","aliases":["WUST"],"campuses":{"青山":"青山区","黄家湖":"洪山区"}}, // https://zs.wust.edu.cn/info/1081/15151.htm
      {"name":"湖北工业大学","district":"洪山区"}, // https://www.hbut.edu.cn/
      {"name":"武汉工程大学","district":"江夏区","campuses":{"武昌":"洪山区","流芳":"江夏区"}}, // https://www.ccgp.gov.cn/cggg/dfgg/zbgg/202605/t20260501_26509309.htm
      {"name":"湖北中医药大学","district":"洪山区","aliases":["湖中医"],"campuses":{"黄家湖":"洪山区","昙华林":"武昌区"}}, // https://hbucm.edu.cn/xxgk/xxzc.htm
      {"name":"武汉交通职业学院","district":"洪山区","aliases":["武汉交通职业技术学院","武交院"]}, // https://www.whtcc.edu.cn/xxgk1/xydt.htm
      {"name":"湖北经济学院","district":"江夏区"}, // https://www.hbue.edu.cn/
      {"name":"华中农业大学","district":"洪山区","aliases":["HZAU"]}, // https://www.hzau.edu.cn/xxgk/xxzc.htm
      {"name":"武汉大学","district":"武昌区","aliases":["武大"],"campuses":{"珞珈山":"武昌区","医学部":"武昌区"}}, // https://www.gaokao.cn/school/42
    ],
    430100: [ // 长沙市
      {"name":"湖南工商大学","district":"岳麓区","campuses":{"南校区":"岳麓区","北校区":"望城区","月亮岛":"望城区"}}, // https://www.hutb.edu.cn/xygg/tzgg/content_97694
      {"name":"中南林业科技大学","district":"天心区"}, // https://www.csuft.edu.cn/xxgk/xxzc.htm
      {"name":"湖南师范大学","district":"岳麓区","aliases":["湖南师大"]}, // https://yjsc.hunnu.edu.cn/__local/2/18/B7/4DB916FA8BDF4CA3AD313D92BFF_6085BD06_93027E.pdf#page=4
      {"name":"湖南大学","district":"岳麓区"}, // https://xxgk.hnu.edu.cn/__local/8/36/31/599C137045878734E4518F6E752_77828E95_7D646.pdf#page=1
      {"name":"长沙理工大学","district":"天心区"}, // https://www.csust.edu.cn/xxgk/xydt.htm
    ],
    440100: [ // 广州市
      {"name":"广东工业大学","district":"番禺区","campuses":{"大学城":"番禺区","东风路":"越秀区","龙洞":"天河区"}}, // https://zsb.gdut.edu.cn/info/1144/4750.htm
      {"name":"广州南方学院","district":"从化区","campuses":{"温泉":"从化区"}}, // https://xb.nfu.edu.cn/index.htm
      {"name":"广州大学","district":"番禺区","campuses":{"大学城":"番禺区","桂花岗":"越秀区","黄埔":"黄埔区"}}, // https://www.gzhu.edu.cn/info/1255/10225.htm
      {"name":"暨南大学","district":"天河区","campuses":{"石牌":"天河区","番禺":"番禺区","广园东":"天河区"}}, // https://jnu.edu.cn/2569/main.htm
      {"name":"广东技术师范大学","district":"天河区","campuses":{"东校区":"天河区","西校区":"天河区","北校区":"越秀区","白云":"白云区"}}, // https://gpnu.edu.cn/xxgk/xxzc.htm
      {"name":"广州工商学院","district":"花都区","campuses":{"花都":"花都区"}}, // https://www.gzgs.edu.cn/xxgk/xyfg/hdxq/1.htm
      {"name":"华南农业大学","district":"天河区"}, // https://jxjy.scau.edu.cn/_t283/4944/list.psp
      {"name":"中山大学","district":"海珠区","campuses":{"南校园":"海珠区","北校园":"越秀区","东校园":"番禺区"}}, // https://www.sysu.edu.cn/xxg/zdxq.htm
    ],
    440300: [ // 深圳市
      {"name":"深圳大学","district":"南山区","campuses":{"粤海":"南山区","丽湖":"南山区"}}, // https://www.gaokao.cn/school/284
      {"name":"深圳信息职业技术大学","district":"龙岗区"}, // https://www.gaokao.cn/school/985
      {"name":"深圳北理莫斯科大学","district":"龙岗区"}, // https://www.gaokao.cn/school/3251
    ],
    440800: [ // 湛江市
      {"name":"岭南师范学院","district":"赤坎区","campuses":{"寸金":"赤坎区","椹川":"赤坎区","湖光":"麻章区"}}, // https://www.lingnan.edu.cn/xxgk/xxzc.htm
      {"name":"广东海洋大学","district":"麻章区","campuses":{"湖光":"麻章区","霞山":"霞山区"}}, // https://www.gdou.edu.cn/xxgk/xxzc.htm
      {"name":"湛江科技学院","district":"麻章区"}, // https://www.zjkju.edu.cn/__local/6/B4/E7/A64F3E8330370029CC53F355149_5DB39904_6A5E4.pdf#page=17
    ],
    450100: [ // 南宁市
      {"name":"广西大学","district":"西乡塘区"}, // https://cicsem.gxu.edu.cn/__local/1/FB/F6/A3D6D4B1A6BCE09E25ABC602F9D_D4E54FF5_D80235.pdf#page=193
      {"name":"南宁市第二中学","district":"青秀区","aliases":["南宁二中"],"campuses":{"新民":"青秀区","凤岭":"青秀区","青运":"良庆区"}}, // https://gx.spb.gov.cn/gxzzyzglj/c106349/c106354/202607/5c5c03075acf4c68862509baf336da13.shtml
      {"name":"南宁市第三中学","district":"青秀区","aliases":["南宁三中"],"campuses":{"青山":"青秀区","青秀":"青秀区","五象":"良庆区"}}, // https://obs.gcy.zfcg.gxzf.gov.cn/guangxi-xc-gov-open-doc/1024FPA/undefined/459900/10007289338/20264/b9ca708c-ab41-4a08-9078-1109e93dddc2.pdf#page=5
    ],
    450200: [ // 柳州市
      {"name":"广西柳州高级中学","district":"城中区","aliases":["柳州高中","柳州高级中学"],"campuses":{"高新":"城中区","柳南":"柳南区"}}, // https://www.amap.com/place/B030402C2K
    ],
    450300: [ // 桂林市
      {"name":"广西师范大学","district":"雁山区","campuses":{"育才":"七星区","王城":"秀峰区","雁山":"雁山区"}}, // https://bkzs.gxnu.edu.cn/2021/0604/c1673a210726/page.htm
      {"name":"桂林电子科技大学","district":"灵川县","campuses":{"金鸡岭":"七星区","六合路":"七星区","花江":"灵川县"}}, // https://www.gaokao.cn/school/532
    ],
    510100: [ // 成都市
      {"name":"四川大学","district":"武侯区","campuses":{"望江":"武侯区","华西":"武侯区","江安":"双流区"}}, // https://global.scu.edu.cn/oso/article/index/11?lang=zh
      {"name":"电子科技大学","district":"郫都区","campuses":{"清水河":"郫都区","沙河":"成华区"}}, // https://www.uestc.edu.cn/xybm/bm.htm
      {"name":"西南交通大学","district":"郫都区","campuses":{"犀浦":"郫都区","九里":"金牛区"}}, // https://www.swjtu.edu.cn/xxgk/xydt.htm
      {"name":"西南财经大学","district":"温江区","campuses":{"柳林":"温江区","光华":"青羊区"}}, // https://oiec.swufe.edu.cn/gywm/about/xxjj.htm
      {"name":"成都理工大学","district":"成华区"}, // https://cmcc.cdut.edu.cn/__local/8/2E/22/25D661E2F264AD4FC860927D27B_97CEC6DD_6B46D.pdf#page=3
      {"name":"西南石油大学","district":"新都区"}, // https://www.swpu.edu.cn/xysh/lxlx.htm
      {"name":"四川师范大学","district":"锦江区","campuses":{"狮子山":"锦江区","成龙":"龙泉驿区"}}, // https://www.sicnu.edu.cn/index/xydt.htm
      {"name":"成都锦城学院","district":"郫都区"}, // https://jy.sicnu.edu.cn/home/electionJob?corpPartId=9227
      {"name":"成都体育学院","district":"简阳市","campuses":{"东部新区":"简阳市","体院路":"武侯区","老校区":"武侯区"}}, // https://yjs.cdsu.edu.cn/info/1046/44212.htm
      {"name":"西华大学","district":"郫都区","campuses":{"郫都":"郫都区","彭州":"彭州市"}}, // https://zb.xhu.edu.cn/_upload/article/files/c8/f9/ca2c48fd4be9af5cc9c479befda2/3be1ee0a-606e-4cd1-90d8-f4264a5460c7.pdf#page=15
      {"name":"成都大学","district":"龙泉驿区"}, // https://oice.cdu.edu.cn/info/1050/3839.htm
      {"name":"成都中医药大学","district":"温江区","campuses":{"温江":"温江区","十二桥":"金牛区"}}, // https://zs.cdutcm.edu.cn/Homecdutcm/Detail?id=1902
      {"name":"电子科技大学成都学院","district":"郫都区","campuses":{"百叶路":"郫都区"}}, // https://www.cduestc.cn/zhaoshengchu/init_3160100/detail/260609014017
      {"name":"成都信息工程大学","district":"双流区","campuses":{"航空港":"双流区","龙泉":"龙泉驿区"}}, // https://english.cuit.edu.cn/info/1062/1744.htm
      {"name":"成都轻工职业技术大学","district":"郫都区","aliases":["成都纺织高等专科学校"],"campuses":{"犀浦":"郫都区","邛崃":"邛崃市"}}, // https://www.cdqg.edu.cn/info/1042/65995.htm
    ],
    510500: [ // 泸州市
      {"name":"西南医科大学","district":"龙马潭区","aliases":["SWMU"],"campuses":{"城北":"龙马潭区","忠山":"江阳区"}}, // https://www.swmu.edu.cn/xqzl/dxzc.htm
    ],
    510600: [ // 德阳市
      {"name":"中国民用航空飞行学院","district":"广汉市"}, // https://www.gaokao.cn/school/267
    ],
    511300: [ // 南充市
      {"name":"川北医学院","district":"顺庆区","campuses":{"顺庆":"顺庆区","临江":"顺庆区"}}, // https://www.gaokao.cn/school/276
      {"name":"西华师范大学","district":"顺庆区","campuses":{"行署":"顺庆区","华凤":"顺庆区"}}, // https://www.gaokao.cn/school/266
    ],
    511700: [ // 达州市
      {"name":"四川文理学院","district":"通川区","campuses":{"南坝":"达川区","莲湖":"通川区"}}, // https://sasu.edu.cn/js/xy.htm
    ],
    511800: [ // 雅安市
      {"name":"四川农业大学","district":"雨城区","aliases":["川农"]}, // https://www.gaokao.cn/school/100
    ],
    610100: [ // 西安市
      {"name":"陕西师范大学","district":"长安区","campuses":{"长安":"长安区","雁塔":"雁塔区"}}, // https://www.gaokao.cn/school/334
      {"name":"西安医学院","district":"未央区","campuses":{"未央":"未央区","含光":"碑林区","高新":"雁塔区"}}, // https://www.gaokao.cn/school/1265
    ],
    610400: [ // 咸阳市
      {"name":"陕西中医药大学","district":"秦都区","campuses":{"北校区":"秦都区"}}, // https://www.gaokao.cn/school/365
    ],
    bj: [ // 北京
      {"name":"北京理工大学","district":"海淀区","campuses":{"中关村":"海淀区","良乡":"房山区"}}, // https://isc.bit.edu.cn/docs/2023-08/41bb001df9e548c2a260c8bf810c22b8.pdf#page=1
      {"name":"中国人民大学","district":"海淀区","aliases":["人民大学","ruc"],"campuses":{"中关村":"海淀区","通州":"通州区","张自忠路":"东城区"}}, // https://xxgk.ruc.edu.cn/gksx/jbxx/gzzd/d88dc1027f6e4cabbcd0d1802751e6b7.htm
      {"name":"北京电影学院","district":"海淀区","campuses":{"海淀":"海淀区","怀柔":"怀柔区"}}, // https://zs.bfa.edu.cn/tgpdf/bfa2026ptlzsjz.pdf#page=8
      {"name":"对外经济贸易大学","district":"朝阳区"}, // https://www.uibe.edu.cn/
      {"name":"华北电力大学","district":"昌平区","aliases":["华电"]}, // https://www.ncepu.edu.cn/kstd/xxdt/index.htm
      {"name":"北京航空航天大学","district":"海淀区","campuses":{"学院路":"海淀区","沙河":"昌平区"}}, // https://xxgk.buaa.edu.cn/info/1002/1133.htm
      {"name":"中央民族大学","district":"海淀区","aliases":["央民"],"campuses":{"海淀":"海淀区","丰台":"丰台区"}}, // https://www.muc.edu.cn/xxgk1/xydt.htm
      {"name":"北京外国语大学","district":"海淀区"}, // https://www.bfsu.edu.cn/
      {"name":"中国传媒大学","district":"朝阳区","aliases":["CUC"]}, // https://cic.cuc.edu.cn/lxwm/listm.htm
      {"name":"中国矿业大学（北京）","district":"海淀区","aliases":["中国矿业大学"],"campuses":{"学院路":"海淀区","沙河":"昌平区"}}, // https://xxgk.cumtb.edu.cn/info/1182/1359.htm
      {"name":"北京大学","district":"海淀区","aliases":["北大"],"campuses":{"医学部":"海淀区","燕园":"海淀区","昌平":"昌平区","新燕园":"昌平区"}}, // https://www.gaokao.cn/school/31
      {"name":"清华大学","district":"海淀区","aliases":["清华"]}, // https://www.gaokao.cn/school/140
      {"name":"北京师范大学","district":"海淀区","aliases":["北师大"],"campuses":{"北校区":"西城区"}}, // https://www.gaokao.cn/school/52
    ],
    cq: [ // 重庆
      {"name":"重庆大学","district":"沙坪坝区"}, // https://www.cqu.edu.cn/xqgk/xxjj.htm
      {"name":"重庆科技大学","district":"沙坪坝区"}, // https://dzb.cqust.edu.cn/info/1168/3758.htm
      {"name":"重庆邮电大学","district":"南岸区"}, // https://www.cqupt.edu.cn/
      {"name":"西南大学","district":"北碚区","campuses":{"北碚":"北碚区","荣昌":"荣昌区"}}, // https://swu.edu.cn/info/1009/1058.htm
      {"name":"重庆医科大学","district":"渝中区","campuses":{"袁家岗":"渝中区","缙云":"沙坪坝区"}}, // https://admin.cq.gov.cn/zwgk/zfxxgkml/zdlyxxgk/jy1/jyzt/gz2026nqggk/zsjz/202606/t20260602_15720224.html
    ],
    sh: [ // 上海
      {"name":"上海大学","district":"宝山区","aliases":["SHU"],"campuses":{"宝山":"宝山区","延长":"静安区","嘉定":"嘉定区"}}, // https://xxgk.shu.edu.cn/info/1086/97704.htm
      {"name":"上海音乐学院实验学校","district":"杨浦区"}, // https://www.shyp.gov.cn/shypq/yqyw-wb-jyjzl-ypzs-czzs/20240407/451853/a9d38ebe98c141e597ca5a3d42b0f29c.pdf#page=2
      {"name":"同济大学","district":"杨浦区","campuses":{"四平路":"杨浦区","嘉定":"嘉定区","沪西":"普陀区","沪北":"静安区","临港":"浦东新区","张江":"浦东新区"}}, // https://www.tongji.edu.cn/xxgk/xqfb.htm
      {"name":"领科教育上海校区","district":"松江区","aliases":["上海ULINK","领科双语"]}, // https://www.ulink.cn/contact/
      {"name":"复旦大学","district":"杨浦区","aliases":["复旦"],"campuses":{"邯郸":"杨浦区","枫林":"徐汇区","江湾":"杨浦区","张江":"浦东新区"}}, // https://www.gaokao.cn/school/132
      {"name":"上海交通大学","district":"闵行区","aliases":["上海交大","上交大"],"campuses":{"闵行":"闵行区","徐汇":"徐汇区","七宝":"闵行区","崇明":"崇明区","黄浦":"黄浦区","浦东":"浦东新区"}}, // https://www.gaokao.cn/school/125
    ],
    tj: [ // 天津
      {"name":"天津大学","district":"南开区","aliases":["天大"],"campuses":{"卫津路":"南开区","北洋园":"津南区","滨海工业研究院":"滨海新区"}}, // https://zs.tju.edu.cn/info/1116/4929.htm
      {"name":"南开大学","district":"南开区","campuses":{"八里台":"南开区","津南":"津南区","滨海":"滨海新区"}}, // https://xxgk.nankai.edu.cn/2024/0122/c2762a535612/page.htm
      {"name":"中国民航大学","district":"东丽区","campuses":{"东丽":"东丽区","宁河":"宁河区"}}, // https://www.cauc.edu.cn/zhv5/xxgk/xxjj.htm
      {"name":"天津外国语大学","district":"河西区","campuses":{"五大道":"河西区","马场道":"河西区","滨海":"滨海新区"}}, // https://www.tjfsu.edu.cn/36/list.htm
      {"name":"天津科技大学","district":"滨海新区","campuses":{"滨海":"滨海新区","河西":"河西区"}}, // https://www.tust.edu.cn/xxgk1/7cd546a1630b4552be61944734c18f36.htm
      {"name":"天津工业大学","district":"西青区"}, // https://www.tiangong.edu.cn/
      {"name":"天津理工大学","district":"西青区"}, // https://www.tjut.edu.cn/tlgk/xxzc.htm
      {"name":"天津财经大学","district":"河西区"}, // https://www.tjufe.edu.cn/tcgk/xydt.htm
      {"name":"河北工业大学","district":"北辰区","campuses":{"北辰":"北辰区","红桥":"红桥区"}}, // https://ugs.hebut.edu.cn/docs/2024-12/221a384a9e8a4c48a77edd0c965b058e.pdf#page=5
      {"name":"天津师范大学","district":"西青区","campuses":{"吴家窑":"河西区"}}, // https://www.tjnu.edu.cn/xxgk/xxzc.htm
      {"name":"天津中医药大学","district":"静海区","campuses":{"团泊":"静海区","玉泉路":"南开区"}}, // https://www.tjutcm.edu.cn/tzgk/xxgk.htm
    ],
  }
};

if (typeof module !== 'undefined') module.exports = BandoriLocations;
