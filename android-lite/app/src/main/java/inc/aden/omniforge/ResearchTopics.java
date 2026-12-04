package inc.aden.omniforge;

import java.text.DateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/** Select public references locally. Only the canonical article titles can leave the device. */
final class ResearchTopics {
    static final String SPACE_NEWS="NASA JPL news";
    static final long DAY=86_400_000L;
    private static final Map<String,Pattern> ARTICLES=new LinkedHashMap<>();
    private static final Pattern DEFINITION=Pattern.compile(
            "^(?:please )?(?:what (?:is|are)|who (?:is|was)|define|tell me about|give me (?:an? )?overview of)\\b");
    private static final Pattern FOLLOW_UP=Pattern.compile(
            "^(?:what (?:is|are) (?:it|that|they|those)|tell me more(?: about (?:it|that))?|give me an overview)[?.! ]*$");
    private static final Pattern UPDATE_REQUEST=Pattern.compile(
            "^(?:please )?(?:what|when|where|who|how|has|have|is|are|did|does|do|tell me|check|find|show me|any|latest|new)\\b");
    private static final Pattern TIMELY=Pattern.compile(
            "\\b(?:latest|what['’]s new|what is new|current(?:ly)?|today|tonight|tomorrow|now|updated?|announcements?|admissions?|deadline|"
            +"released|result|opening|closed|prices?|weather|news|this (?:week|month|year)|202[0-9]|203[0-9])\\b");

    static {
        article(SPACE_NEWS,"nasa|jpl|jet propulsion laboratory|nasa missions?");
        article("Yaba College of Technology","yabatech|yaba college of technology");
        article("Joint Admissions and Matriculation Board","jamb|joint admissions and matriculation board");
        article("Student Industrial Work Experience Scheme","siwes|student industrial work experience scheme");
        article("GitHub","github");
        article("Cloudflare","cloudflare");
        article("Ollama","ollama");
        article("Android (operating system)","android");
        article("Python (programming language)","python programming|python language");
        article("JavaScript","javascript");
        article("Large language model","large language models?|llms?");
        article("Solar energy","solar energy|solar power");
        article("Photovoltaics","photovoltaics?|solar panels?");
        article("Boolean algebra","boolean algebra");
        article("Binary number","binary (?:numbers?|system)");
        article("Logic gate","logic gates?");
        article("Ohm's law","ohm['’]s law");
        article("Capacitor","capacitors?");
        article("Transistor","transistors?");
        article("Electric motor","electric motors?");
        article("Photosynthesis","photosynthesis");
        article("Fraction","fractions?");
        article("Differential calculus","differential calculus|derivatives? in calculus");
        article("Lagos","lagos");
        article("Nigeria","nigeria");
    }

    private ResearchTopics(){}

    private static void article(String title,String names){
        ARTICLES.put(title,Pattern.compile("\\b(?:"+names+")\\b",Pattern.CASE_INSENSITIVE|Pattern.UNICODE_CASE));
    }

    static List<String> subjects(String message){
        List<String> matched=new ArrayList<>();
        for(Map.Entry<String,Pattern> article:ARTICLES.entrySet()){
            if(article.getValue().matcher(message).find())matched.add(article.getKey());
        }
        return matched;
    }

    static List<String> targets(List<String> latestFirst,int limit){
        List<String> titles=new ArrayList<>();
        for(String message:latestFirst){
            for(String title:subjects(message)){
                if(!titles.contains(title))titles.add(title);
                if(titles.size()>=limit)return titles;
            }
        }
        return titles;
    }

    static boolean timely(String question){
        String text=question.toLowerCase(Locale.ROOT).trim();
        return UPDATE_REQUEST.matcher(text).find()&&TIMELY.matcher(text).find();
    }

    static String lookup(String question,String earlier){
        String text=question.toLowerCase(Locale.ROOT).trim();
        List<String> direct=subjects(text);
        if(timely(text)){
            boolean wantsNews=text.matches(".*\\b(?:news|updates?|latest|what['’]s new|what is new)\\b.*");
            boolean shortFollowUp=text.matches("(?:any (?:new )?(?:news|updates?)|what(?:['’]s| is) new)[?.! ]*");
            List<String> context=direct.isEmpty()&&shortFollowUp?subjects(earlier):direct;
            return wantsNews&&context.size()==1&&context.contains(SPACE_NEWS)?SPACE_NEWS:null;
        }
        var prefix=DEFINITION.matcher(text);
        if(prefix.find()&&direct.size()==1&&!direct.contains(SPACE_NEWS)){
            String subject=text.substring(prefix.end()).trim().replaceFirst("^(?:an?|the) ", "")
                    .replaceFirst("[?.! ]+$", "");
            if(ARTICLES.get(direct.get(0)).matcher(subject).matches())return direct.get(0);
        }
        if(FOLLOW_UP.matcher(text).matches()){
            List<String> previous=subjects(earlier);
            if(previous.size()==1&&!previous.contains(SPACE_NEWS))return previous.get(0);
        }
        return null;
    }

    static boolean due(long checked,long now){
        return checked<=0||checked>now||now-checked>=DAY;
    }

    static String describe(String title,String extract,long checked,long now){
        String date=DateFormat.getDateTimeInstance(DateFormat.MEDIUM,DateFormat.SHORT).format(new Date(checked));
        if(SPACE_NEWS.equals(title)){
            return title+"\n\n"+extract+"\n\nNASA Jet Propulsion Laboratory · checked "+date
                    +(due(checked,now)?" · older saved copy":"");
        }
        String link="https://en.wikipedia.org/wiki/"+title.replace(' ','_').replace("'", "%27")
                .replace("(", "%28").replace(")", "%29");
        return title+"\n\n"+extract+"\n\nWikipedia · checked "+date
                +(due(checked,now)?" · older saved copy":"")+"\n"+link;
    }
}
