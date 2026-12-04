package inc.aden.omniforge;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class ResearchJob extends JobService {
    private static final int SOON=17101, PERIODIC=17102;
    private static final ExecutorService EXECUTOR=Executors.newSingleThreadExecutor();
    private final Handler main=new Handler(Looper.getMainLooper());
    private final Map<Integer,Run> active=new HashMap<>();

    static void schedule(Context context){
        if(!new ResearchStore(context).enabled())return;
        JobScheduler scheduler=context.getSystemService(JobScheduler.class);
        ComponentName endpoint=new ComponentName(context,ResearchJob.class);
        if(scheduler.getPendingJob(PERIODIC)==null){
            scheduler.schedule(new JobInfo.Builder(PERIODIC,endpoint)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true)
                    .setPeriodic(ResearchTopics.DAY).build());
        }
        if(scheduler.getPendingJob(SOON)==null){
            scheduler.schedule(new JobInfo.Builder(SOON,endpoint)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true)
                    .setMinimumLatency(60_000L).setBackoffCriteria(60_000L,JobInfo.BACKOFF_POLICY_EXPONENTIAL).build());
        }
    }

    static void cancel(Context context){
        JobScheduler scheduler=context.getSystemService(JobScheduler.class);
        scheduler.cancel(SOON);
        scheduler.cancel(PERIODIC);
    }

    @Override public boolean onStartJob(JobParameters params){
        Run run=new Run();
        active.put(params.getJobId(),run);
        EXECUTOR.execute(()->{
            boolean retry=false;
            try{retry=refresh(run);}catch(RuntimeException unavailable){retry=true;}
            final boolean reschedule=retry;
            main.post(()->{
                if(active.get(params.getJobId())!=run)return;
                active.remove(params.getJobId());
                jobFinished(params,reschedule);
            });
        });
        return true;
    }

    @Override public boolean onStopJob(JobParameters params){
        Run run=active.remove(params.getJobId());
        if(run!=null)run.cancel();
        return new ResearchStore(this).enabled();
    }

    @Override public void onDestroy(){
        for(Run run:active.values())run.cancel();
        active.clear();
        super.onDestroy();
    }

    private static final class Run {
        private boolean stopped;
        synchronized boolean stopped(){return stopped;}
        synchronized void cancel(){stopped=true;}
    }

    private boolean refresh(Run run) {
        ResearchStore store=new ResearchStore(this);
        if(run.stopped()||!store.enabled())return false;
        long revision=store.generation();
        long now=System.currentTimeMillis();
        List<JSONObject> history=new LocalHistory(this).messages();
        List<String> recent=new ArrayList<>();
        for(int i=history.size()-1;i>=0&&recent.size()<12;i--){
            JSONObject message=history.get(i);
            long time=message.optLong("at");
            if("user".equals(message.optString("role"))&&time>0&&time<=now&&now-time<7*ResearchTopics.DAY)
                recent.add(message.optString("text"));
        }
        boolean retry=false;
        for(String title:ResearchTopics.targets(recent,3)){
            if(run.stopped()||!store.enabled()||store.generation()!=revision)return false;
            ResearchStore.Record cached=store.read(title);
            if(cached!=null&&!ResearchTopics.due(cached.checked,now))continue;
            try{
                String extract=fetch(run,title);
                if(extract!=null&&!run.stopped())store.write(title,extract,System.currentTimeMillis(),revision);
            }catch(Exception unavailable){retry=true;}
        }
        return retry;
    }

    private String fetch(Run run,String title) throws Exception {
        boolean feed=ResearchTopics.SPACE_NEWS.equals(title);
        String target=feed?"https://www.jpl.nasa.gov/feeds/news/":"https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2"
                +"&prop=extracts&exintro=1&explaintext=1&exchars=850&titles="
                +URLEncoder.encode(title,"UTF-8");
        HttpURLConnection connection=(HttpURLConnection)new URL(target).openConnection();
        connection.setConnectTimeout(6000);
        connection.setReadTimeout(6000);
        connection.setInstanceFollowRedirects(false);
        connection.setRequestProperty("User-Agent","OMNIFORGE-Android/0.1 (https://github.com/fayemijames42-cell/omniforge-mike)");
        connection.setRequestProperty("Accept",feed?"application/rss+xml, application/xml, text/xml":"application/json");
        if(run.stopped())return null;
        try{
            if(connection.getResponseCode()!=200)throw new IOException("Reference source unavailable.");
            byte[] bytes;
            try(InputStream input=connection.getInputStream()){
                java.io.ByteArrayOutputStream response=new java.io.ByteArrayOutputStream();
                byte[] chunk=new byte[2048];
                int count;
                long deadline=android.os.SystemClock.elapsedRealtime()+10_000L;
                while((count=input.read(chunk))!=-1){
                    if(run.stopped())return null;
                    if(response.size()+count>(feed?1_048_576:16_384)||android.os.SystemClock.elapsedRealtime()>deadline)
                        throw new IOException("Reference response exceeded limits.");
                    response.write(chunk,0,count);
                }
                bytes=response.toByteArray();
            }
            if(feed)return news(bytes);
            JSONObject result=new JSONObject(new String(bytes,StandardCharsets.UTF_8));
            JSONArray pages=result.getJSONObject("query").getJSONArray("pages");
            JSONObject page=pages.optJSONObject(0);
            if(page==null||page.has("missing")||!title.equalsIgnoreCase(page.optString("title")))return null;
            String text=page.optString("extract").trim();
            return text.isEmpty()?null:text.substring(0,Math.min(text.length(),1000));
        }finally{
            connection.disconnect();
        }
    }
    private static String news(byte[] bytes) throws Exception {
        String xml=new String(bytes,StandardCharsets.UTF_8);
        if(xml.contains("<!DOCTYPE")||xml.contains("<!ENTITY"))throw new IOException("Invalid feed.");
        org.xmlpull.v1.XmlPullParser parser=android.util.Xml.newPullParser();
        parser.setInput(new java.io.StringReader(xml));
        List<String> items=new ArrayList<>();
        String title="",date="",link="";
        int itemDepth=-1;
        for(int event=parser.next();event!=org.xmlpull.v1.XmlPullParser.END_DOCUMENT;event=parser.next()){
            String tag=parser.getName();
            if(event==org.xmlpull.v1.XmlPullParser.START_TAG){
                if("item".equals(tag)){
                    itemDepth=parser.getDepth();
                    title="";date="";link="";
                }else if(itemDepth>=0&&parser.getDepth()==itemDepth+1){
                    if("title".equals(tag))title=parser.nextText().trim();
                    if("pubDate".equals(tag))date=parser.nextText().trim();
                    if("link".equals(tag))link=parser.nextText().trim();
                }
            }else if(event==org.xmlpull.v1.XmlPullParser.END_TAG&&"item".equals(tag)){
                if(!title.isEmpty()&&!date.isEmpty()&&link.startsWith("https://www.jpl.nasa.gov/")){
                    items.add(title+" ("+date+")\n"+link);
                    if(items.size()==3)break;
                }
                itemDepth=-1;
            }
        }
        return items.isEmpty()?null:String.join("\n\n",items);
    }

}
