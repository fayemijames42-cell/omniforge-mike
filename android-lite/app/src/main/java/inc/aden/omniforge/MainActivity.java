package inc.aden.omniforge;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Build;
import android.os.StatFs;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.FileOutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * OMNIFORGE Android Lite: designed for Android 10 and low-memory devices.
 * No Cloudflare APIs, hidden network inference or fictitious AI responses.
 * GGUF model loading and generation are guarded by resource checks.
 */
public final class MainActivity extends Activity {
    private static final int IMPORT_MODEL=41;
    private static final int EXPORT_HISTORY=42;
    private static final int RESTORE_HISTORY=43;
    private static final int BACKGROUND=0xff09121f;
    private static final int SURFACE=0xff142238;
    private static final int EDGE=0xff304563;
    private static final int LIGHT=0xffedf4ff;
    private static final int MUTED=0xffa4b8d3;
    private static final int ACCENT=0xff8db4ff;
    private static final int MINT=0xff9ee0c4;

    private LinearLayout root, messages;
    private ScrollView scroll;
    private EditText composer;
    private TextView status, modelInfo;
    private Button send, importButton, clearButton;
    private LocalHistory history;
    // Serialize operations on the process-wide native model across activity recreation.
    private static final ExecutorService worker=Executors.newSingleThreadExecutor();
    private enum Operation { IDLE, LOADING_MODEL, GENERATING, RESTORING_CHAT }
    private Operation operation=Operation.IDLE;
    private boolean loaded;
    private boolean stopRequested;
    private boolean checkingInstalledModel;
    private Runnable pendingDocument;
    private File modelDirectory(){return new File(getFilesDir(),"models");}
    private File model(){return new File(modelDirectory(),"michelle.gguf");}
    private File stagedModel(){return new File(modelDirectory(),"import.partial");}

    @Override public void onCreate(Bundle savedInstance){
        super.onCreate(savedInstance);
        getWindow().setStatusBarColor(BACKGROUND);
        getWindow().setNavigationBarColor(BACKGROUND);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        history=new LocalHistory(this);
        renderShell();
        rebuildHistory();
        checkingInstalledModel=true;
        setOperation(Operation.LOADING_MODEL,"Checking for an installed model…");
        worker.execute(this::restoreInstalledModel);
        ResearchJob.schedule(this);
    }
    private GradientDrawable background(int base,int stroke,int radius){
        GradientDrawable result=new GradientDrawable();
        result.setColor(base);result.setCornerRadius(dp(radius));
        if(stroke!=0)result.setStroke(dp(1),stroke);
        return result;
    }
    private GradientDrawable gradient(int top,int bottom,int radius){
        GradientDrawable shape=new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{top,bottom});
        shape.setCornerRadius(dp(radius));return shape;
    }
    private int dp(int value){return Math.round(getResources().getDisplayMetrics().density*value);}
    private TextView label(String text,int sp,int color,boolean bold){
        TextView v=new TextView(this);v.setText(text);v.setTextSize(sp);v.setTextColor(color);
        if(bold)v.setTypeface(Typeface.create("sans-serif-medium",Typeface.BOLD));
        return v;
    }
    private LinearLayout column(){LinearLayout view=new LinearLayout(this);view.setOrientation(LinearLayout.VERTICAL);return view;}
    private LinearLayout row(){LinearLayout view=new LinearLayout(this);view.setOrientation(LinearLayout.HORIZONTAL);view.setGravity(Gravity.CENTER_VERTICAL);return view;}
    private LinearLayout.LayoutParams margins(int w,int h,int l,int t,int r,int b){
        LinearLayout.LayoutParams params=new LinearLayout.LayoutParams(w,h);
        params.setMargins(dp(l),dp(t),dp(r),dp(b));return params;
    }
    private Button button(String title,boolean primary){
        Button result=new Button(this);
        result.setText(title);result.setTextSize(12);result.setAllCaps(false);result.setTextColor(primary?BACKGROUND:LIGHT);
        result.setPadding(dp(10),dp(2),dp(10),dp(2));
        result.setMinHeight(dp(42));
        result.setBackground(background(primary?ACCENT:SURFACE,primary?0:EDGE,12));
        return result;
    }
    private void renderShell(){
        root=column();root.setBackgroundColor(BACKGROUND);
        if(Build.VERSION.SDK_INT>=35){
            root.setOnApplyWindowInsetsListener((view,insets)->{
                android.graphics.Insets padding=insets.getInsets(WindowInsets.Type.systemBars()
                        |WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                view.setPadding(padding.left,padding.top,padding.right,padding.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
        ScrollView chrome=new ScrollView(this);chrome.setFillViewport(false);
        LinearLayout top=column();top.setPadding(dp(18),dp(20),dp(18),dp(4));
        chrome.addView(top);
        root.addView(chrome,new LinearLayout.LayoutParams(-1,-2));
        LinearLayout head=row();
        TextView glyph=label("O✦",22,ACCENT,true);
        glyph.setGravity(Gravity.CENTER);
        glyph.setBackground(gradient(0xff254372,0xff151e37,14));
        head.addView(glyph,margins(dp(50),dp(50),0,0,12,0));
        LinearLayout identity=column();
        identity.addView(label("OMNIFORGE",16,LIGHT,true));
        TextView maker=label("MICHELLE  ·  ADEN INC.",10,MUTED,true);maker.setLetterSpacing(.08f);
        identity.addView(maker,margins(-1,-2,0,4,0,0));
        head.addView(identity,new LinearLayout.LayoutParams(0,-2,1));
        Button research=button("Research",false);
        research.setOnClickListener(v->showResearchSettings());
        head.addView(research);
        top.addView(head);

        LinearLayout hero=column();
        hero.setPadding(dp(16),dp(15),dp(16),dp(15));
        hero.setBackground(gradient(0xff203a62,0xff121e32,17));
        hero.addView(label("Your private AI workspace",19,LIGHT,true));
        TextView summary=label("Ask, calculate, learn and keep your notes—without accounts or cloud AI.",12,0xffc0d1eb,false);
        summary.setLineSpacing(dp(2),1f);
        hero.addView(summary,margins(-1,-2,0,7,0,8));
        modelInfo=label("",11,MINT,false);hero.addView(modelInfo);
        top.addView(hero,margins(-1,-2,0,18,0,0));

        LinearLayout tools=row();
        importButton=button("＋ Import model",true);
        importButton.setOnClickListener(v->selectModel());
        tools.addView(importButton,new LinearLayout.LayoutParams(0,dp(48),1));
        Button noteButton=button("Notes",false);
        noteButton.setOnClickListener(v->openNotes());
        tools.addView(noteButton,margins(ViewGroup.LayoutParams.WRAP_CONTENT,dp(48),8,0,0,0));
        Button export=button("Backup",false);
        export.setOnClickListener(v->showBackupOptions());
        tools.addView(export,margins(ViewGroup.LayoutParams.WRAP_CONTENT,dp(48),8,0,0,0));
        top.addView(tools,margins(-1,dp(48),0,13,0,0));

        status=label("Checking local AI…",12,MUTED,false);
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        status.setPadding(dp(13),dp(10),dp(13),dp(10));
        status.setBackground(background(SURFACE,EDGE,12));
        top.addView(status,margins(-1,-2,0,12,0,11));
        LinearLayout section=row();
        section.addView(label("CONVERSATION",11,MUTED,true),new LinearLayout.LayoutParams(0,-2,1));
        clearButton=button("Clear chat",false);
        clearButton.setOnClickListener(v->confirmClear());
        section.addView(clearButton);
        top.addView(section,margins(-1,-2,1,0,1,7));

        scroll=new ScrollView(this);
        scroll.setFillViewport(true);
        messages=column();messages.setPadding(dp(18),dp(10),dp(18),dp(18));
        scroll.addView(messages);
        root.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));

        LinearLayout bottom=column();
        bottom.setPadding(dp(14),dp(8),dp(14),dp(14));
        bottom.setBackgroundColor(0xff101c2d);
        LinearLayout inputRow=row();
        composer=new EditText(this);
        composer.setHint("Ask MICHELLE or calculate 2 * 3…");
        composer.setHintTextColor(0xff8294b1);composer.setTextColor(LIGHT);
        composer.setTextSize(14);composer.setMinLines(1);composer.setMaxLines(4);
        composer.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_MULTI_LINE|InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        composer.setPadding(dp(13),dp(8),dp(13),dp(8));
        composer.setBackground(background(SURFACE,EDGE,13));
        inputRow.addView(composer,new LinearLayout.LayoutParams(0,-2,1));
        send=button("Send",true);
        send.setOnClickListener(v->{
            if(operation==Operation.GENERATING)stopGeneration();
            else sendMessage();
        });
        inputRow.addView(send,margins(ViewGroup.LayoutParams.WRAP_CONTENT,dp(48),8,0,0,0));
        bottom.addView(inputRow);
        TextView foot=label("OFFLINE · LOCAL STORAGE · NO CLOUD FEES",10,0xff8298b8,true);
        foot.setGravity(Gravity.CENTER);foot.setLetterSpacing(.12f);
        bottom.addView(foot,margins(-1,-2,0,10,0,0));
        root.addView(bottom);
    }
    private void onUi(Runnable action){
        runOnUiThread(()->{if(!isFinishing()&&!isDestroyed())action.run();});
    }
    private void updateStatus(String message){
        onUi(()->{
            status.setText(message);
            modelInfo.setText("Android "+Build.VERSION.RELEASE+" · "+Build.SUPPORTED_ABIS[0]
                    +" · "+(loaded?"AI READY":"LOCAL TOOLS READY"));
        });
    }
    private void setOperation(Operation next,String message){
        operation=next;
        boolean idle=next==Operation.IDLE;
        send.setText(next==Operation.GENERATING?"Stop":"Send");
        send.setEnabled(idle||next==Operation.GENERATING);
        importButton.setEnabled(idle&&ModelBridge.supported());
        clearButton.setEnabled(idle);
        updateStatus(message);
    }
    private void stopGeneration(){
        if(operation!=Operation.GENERATING||stopRequested)return;
        stopRequested=true;
        ModelBridge.nativeStop();
        send.setEnabled(false);
        updateStatus("Stopping local generation…");
    }
    private void bubble(String role,String text,String engine){
        LinearLayout line=column();
        boolean mine="user".equals(role);
        line.setPadding(dp(14),dp(11),dp(14),dp(13));
        line.setBackground(background(mine?0xff274773:SURFACE,mine?0:EDGE,15));
        TextView by=label(mine?"YOU":engine,10,mine?0xffcee2ff:MINT,true);
        by.setLetterSpacing(.09f);
        line.addView(by);
        TextView body=label(text,14,LIGHT,false);
        body.setLineSpacing(dp(3),1f);
        body.setTextIsSelectable(true);
        line.addView(body,margins(-1,-2,0,5,0,0));
        LinearLayout.LayoutParams lp=margins(-1,-2,mine?37:0,3,mine?0:23,10);
        messages.addView(line,lp);
        scroll.post(()->scroll.fullScroll(View.FOCUS_DOWN));
    }
    private void rebuildHistory(){
        messages.removeAllViews();
        List<JSONObject> all=history.messages();
        if(all.isEmpty()){
            LinearLayout welcome=column();
            welcome.setPadding(dp(18),dp(25),dp(18),dp(24));
            welcome.addView(label("A quiet space to think.",22,LIGHT,true));
            TextView subtitle=label("Your chats remain on this device. Start with a calculation or import a local language model for conversation.",13,MUTED,false);
            subtitle.setLineSpacing(dp(3),1f);
            welcome.addView(subtitle,margins(-1,-2,0,9,0,0));
            messages.addView(welcome);
        }else{
            for(JSONObject item:all)bubble(item.optString("role"),item.optString("text"),item.optString("engine","MICHELLE"));
        }
    }
    private void sendMessage(){
        String text=composer.getText().toString().trim();
        if(text.isEmpty()||operation!=Operation.IDLE)return;
        if(text.length()>1800){updateStatus("Keep each message under 1,800 characters on this device.");return;}
        if(!history.add("user",text,"YOU")){updateStatus("Storage failed. Export your chat before continuing.");return;}
        composer.setText("");
        rebuildHistory();
        ResearchJob.schedule(this);
        String arithmetic=OfflineMath.solve(text);
        if(arithmetic!=null){
            if(!history.add("michelle",arithmetic,"OFFLINE CALCULATOR"))updateStatus("Could not save calculation.");
            rebuildHistory();return;
        }
        if(answerFromResearch(text))return;
        if(!loaded){
            updateStatus("A local language model is not loaded. Choose 'Import model' to enable real AI conversations.");
            return;
        }
        ActivityManager.MemoryInfo info=new ActivityManager.MemoryInfo();
        ((ActivityManager)getSystemService(ACTIVITY_SERVICE)).getMemoryInfo(info);
        if(info.lowMemory||info.availMem<300L*1024*1024){
            updateStatus("Android has insufficient free RAM to start inference safely. Close other apps and try again.");
            return;
        }
        final String prompt=buildPrompt(text);
        stopRequested=false;
        ModelBridge.nativePrepareReply();
        setOperation(Operation.GENERATING,"MICHELLE is generating locally. The first reply can be slow on 2 GB RAM.");
        worker.execute(()->{
            try {
                String response=ModelBridge.nativeReply(prompt,128);
                onUi(()->finishGeneration(response,null));
            }catch(RuntimeException | LinkageError error){
                onUi(()->finishGeneration(null,error));
            }
        });
    }
    private void showResearchSettings(){
        ResearchStore store=new ResearchStore(this);
        boolean enabled=store.enabled();
        new AlertDialog.Builder(this).setTitle("Background research")
                .setMessage((enabled?"Background research is on.":"Background research is off.")
                        +" Michelle can silently prepare for likely follow-ups based on recent chats. "
                        +"It checks supported public topics using Wikipedia and NASA JPL. Wikipedia receives "
                        +"only public article titles. Chats stay here. Michelle responds when you ask.")
                .setPositiveButton(enabled?"Turn off":"Turn on",(dialog,which)->{
                    if(!store.setEnabled(!enabled)){
                        updateStatus("Could not save the research setting.");
                        return;
                    }
                    if(enabled)ResearchJob.cancel(this);
                    else ResearchJob.schedule(this);
                    updateStatus(enabled?"Background research turned off.":"Background research turned on.");
                })
                .setNegativeButton("Close",null).show();
    }

    private boolean answerFromResearch(String question){
        ResearchStore store=new ResearchStore(this);
        if(!store.enabled())return false;
        List<JSONObject> messages=history.messages();
        String previous="";
        for(int i=messages.size()-2;i>=0;i--){
            JSONObject message=messages.get(i);
            if("user".equals(message.optString("role"))){
                previous=message.optString("text");
                break;
            }
        }
        String title=ResearchTopics.lookup(question,previous);
        ResearchStore.Record found=title==null?null:store.read(title);
        String answer;
        if(found!=null){
            answer=ResearchTopics.describe(title,found.extract,found.checked,System.currentTimeMillis());
        }else if(ResearchTopics.timely(question)){
            answer="I don’t have a matching, dated source for that update. "
                    +"I can only verify current information covered by the sources I’ve checked.";
        }else{
            return false;
        }
        if(!history.add("michelle",answer,"SAVED RESEARCH"))updateStatus("Could not save this response.");
        rebuildHistory();
        return true;
    }

    private void finishGeneration(String response,Throwable error){
        String message;
        if(stopRequested){
            message="Generation stopped. Your message was kept.";
        }else if(error!=null){
            message="Local inference failed: "+error.getMessage();
        }else if(response==null||response.trim().isEmpty()){
            message="The local model returned no text. Try a shorter message.";
        }else if(!history.add("michelle",response.trim(),"ON-DEVICE AI")){
            message="Could not save the model response.";
        }else{
            rebuildHistory();
            message="Generated locally. Verify important claims and calculations.";
        }
        setOperation(Operation.IDLE,message);
    }
    private String buildPrompt(String current){
        StringBuilder out=new StringBuilder();
        out.append("<|im_start|>system\nYou are MICHELLE, a private offline AI in OMNIFORGE by ADEN INC. Be helpful, clear and concise. Admit uncertainty. You have no internet access or external app control. Never invent actions, current data or sources.<|im_end|>\n");
        List<JSONObject> all=history.messages();
        List<JSONObject> completed=new ArrayList<>(4);
        // Preserve up to two completed turns and exclude the current or abandoned prompts.
        for(int i=all.size()-2;i>0&&completed.size()<4;i--){
            JSONObject reply=all.get(i);
            JSONObject question=all.get(i-1);
            if("michelle".equals(reply.optString("role"))&&"user".equals(question.optString("role"))){
                completed.add(0,reply);
                completed.add(0,question);
                i--;
            }
        }
        for(JSONObject item:completed){
            String role="user".equals(item.optString("role"))?"user":"assistant";
            String text=item.optString("text");
            out.append("<|im_start|>").append(role).append('\n')
                    .append(text,0,Math.min(text.length(),220)).append("<|im_end|>\n");
        }
        out.append("<|im_start|>user\n").append(current).append("<|im_end|>\n<|im_start|>assistant\n");
        return out.toString();
    }
    private void selectModel(){
        if(operation!=Operation.IDLE||!ModelBridge.supported())return;
        new AlertDialog.Builder(this)
                .setTitle("Offline language model")
                .setMessage("Choose a trusted GGUF model file from your phone. For this 2 GB device, start with Qwen2.5 0.5B Instruct Q4_K_M. The 491 MB model needs at least about 650 MB available storage for import and temporary files. The model remains private; nothing is uploaded.")
                .setPositiveButton("Choose GGUF",(d,w)->{
                    Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    intent.setType("*/*");intent.addCategory(Intent.CATEGORY_OPENABLE);
                    startActivityForResult(intent,IMPORT_MODEL);
                })
                .setNeutralButton("Get official model",(d,w)->{
                    new AlertDialog.Builder(this)
                            .setTitle("Model download · about 491 MB")
                            .setMessage("This opens the official Qwen model page in your browser. Downloading approximately 491 MB may incur mobile-data charges. You can also transfer the GGUF file from another device. After importing it, MICHELLE runs the model offline.")
                            .setPositiveButton("Open official page",(confirm,choice)->{
                                try{
                                    startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/blob/main/qwen2.5-0.5b-instruct-q4_k_m.gguf")));
                                }catch(android.content.ActivityNotFoundException e){updateStatus("No web browser is installed. Transfer a trusted GGUF file to the phone instead.");}
                            })
                            .setNegativeButton("Cancel",null).show();
                })
                .setNegativeButton("Cancel",null).show();
    }
    private void requireModelMemory(){
        ActivityManager.MemoryInfo info=new ActivityManager.MemoryInfo();
        ((ActivityManager)getSystemService(ACTIVITY_SERVICE)).getMemoryInfo(info);
        if(info.lowMemory)throw new IllegalStateException("Android reports low memory. Close other apps and try again.");
    }
    private void loadModel(File file){
        if(!ModelBridge.nativeLoad(file.getAbsolutePath()))
            throw new IllegalStateException("The selected model could not be loaded.");
    }
    private void finishModel(boolean ready,String message){
        onUi(()->{
            loaded=ready;
            // A file operation from a previous activity can finish during recreation.
            history=new LocalHistory(this);
            rebuildHistory();
            setOperation(Operation.IDLE,message);
            checkingInstalledModel=false;
            Runnable deferred=pendingDocument;
            pendingDocument=null;
            if(deferred!=null)deferred.run();
        });
    }
    private void restoreInstalledModel(){
        if(!ModelBridge.supported()){
            finishModel(false,"Native AI unavailable on this Android architecture. Notes and calculations still work.");
            return;
        }
        File partial=stagedModel();
        if(partial.exists())partial.delete();
        if(!model().isFile()){
            finishModel(false,"No local AI model installed. Import a GGUF file to enable offline chat.");
            return;
        }
        try{
            requireModelMemory();
            updateStatus("Loading the installed model…");
            loadModel(model());
            finishModel(true,"On-device model loaded. Ask MICHELLE a short question.");
        }catch(RuntimeException | LinkageError error){
            finishModel(false,"Could not load model: "+error.getMessage());
        }
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(result!=RESULT_OK||data==null||data.getData()==null)return;
        Uri uri=data.getData();
        if(checkingInstalledModel&&(request==IMPORT_MODEL||request==RESTORE_HISTORY)){
            // A system picker can return while a recreated activity is still starting up.
            pendingDocument=()->openDocumentResult(request,uri);
        }else{
            openDocumentResult(request,uri);
        }
    }
    private void openDocumentResult(int request,Uri uri){
        if(request==IMPORT_MODEL)importModel(uri);
        if(request==EXPORT_HISTORY)writeExport(uri);
        if(request==RESTORE_HISTORY)restoreHistory(uri);
    }
    private void importModel(Uri uri){
        if(!ModelBridge.supported()){
            updateStatus("Native AI is unavailable on this Android architecture.");
            return;
        }
        if(operation!=Operation.IDLE){
            updateStatus("Wait for the current operation to finish before importing a model.");
            return;
        }
        setOperation(Operation.LOADING_MODEL,"Reading and verifying the selected GGUF file…");
        boolean previouslyLoaded=loaded;
        worker.execute(()->{
            File installed=model();
            File partial=stagedModel();
            boolean replacementStarted=false;
            try {
                copyModel(uri,partial);
                requireModelMemory();
                updateStatus("Checking whether the new model runs on this device…");
                replacementStarted=true;
                loadModel(partial);
                Files.move(partial.toPath(),installed.toPath(),StandardCopyOption.ATOMIC_MOVE,
                        StandardCopyOption.REPLACE_EXISTING);
                finishModel(true,"On-device model installed and ready.");
            }catch(Exception | LinkageError error){
                boolean ready=previouslyLoaded;
                if(replacementStarted){
                    ModelBridge.nativeRelease();
                    ready=false;
                    if(previouslyLoaded&&installed.isFile()){
                        try{
                            requireModelMemory();
                            loadModel(installed);
                            ready=true;
                        }catch(RuntimeException | LinkageError ignored){}
                    }
                }
                String recovery=ready?" The previous model is ready.":installed.isFile()?" The previous model file was kept.":"";
                finishModel(ready,"Model import failed: "+error.getMessage()+recovery);
            }finally{
                if(partial.exists())partial.delete();
            }
        });
    }
    private void copyModel(Uri uri,File partial) throws java.io.IOException{
        File directory=modelDirectory();
        if(!directory.isDirectory()&&!directory.mkdirs())throw new IllegalStateException("Cannot create private model folder.");
        long free=new StatFs(directory.getAbsolutePath()).getAvailableBytes();
        if(free<560L*1024*1024)throw new IllegalStateException("Not enough free storage for the model and temporary files.");
        long storageLimit=free-125L*1024*1024;
        try(InputStream in=getContentResolver().openInputStream(uri);
            FileOutputStream out=new FileOutputStream(partial)){
            if(in==null)throw new IllegalStateException("The selected file cannot be opened.");
            if(in.read()!='G'||in.read()!='G'||in.read()!='U'||in.read()!='F')
                throw new IllegalArgumentException("Not a GGUF model file.");
            out.write(new byte[]{'G','G','U','F'});
            long length=4;
            byte[] buffer=new byte[65536];
            int got;
            while((got=in.read(buffer))>=0){
                length+=got;
                if(length>900L*1024*1024)throw new IllegalArgumentException("This model is too large for Android Lite.");
                if(length>storageLimit)throw new IllegalStateException("Not enough free storage to import this model.");
                out.write(buffer,0,got);
            }
            if(length<10L*1024*1024)throw new IllegalArgumentException("Model file is incomplete.");
            out.getFD().sync();
        }
    }
    private void showBackupOptions(){
        new AlertDialog.Builder(this).setTitle("Local conversation backup")
                .setMessage("Export your saved chat as JSON, or restore a previously exported OMNIFORGE Android Lite backup. Restoring replaces the current saved conversation.")
                .setPositiveButton("Export",(d,w)->exportHistory())
                .setNeutralButton("Restore",(d,w)->confirmRestore())
                .setNegativeButton("Cancel",null).show();
    }
    private void confirmRestore(){
        new AlertDialog.Builder(this).setTitle("Replace saved conversation?")
                .setMessage("Restoring a backup replaces your current conversation. Export your existing chat first if you want to keep it. Private notes and the local model are not affected.")
                .setPositiveButton("Choose backup",(d,w)->{
                    Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    intent.setType("application/json");intent.addCategory(Intent.CATEGORY_OPENABLE);
                    startActivityForResult(intent,RESTORE_HISTORY);
                })
                .setNegativeButton("Cancel",null).show();
    }
    private void restoreHistory(Uri uri){
        if(operation!=Operation.IDLE){
            updateStatus("Wait for the current operation to finish before restoring a backup.");
            return;
        }
        setOperation(Operation.RESTORING_CHAT,"Validating and restoring the selected backup…");
        worker.execute(()->{
            try(InputStream in=getContentResolver().openInputStream(uri)){
                if(in==null)throw new IllegalStateException("Cannot open the selected backup.");
                ByteArrayOutputStream buffer=new ByteArrayOutputStream();
                byte[] chunk=new byte[8192];int count;
                while((count=in.read(chunk))>=0){
                    if(count==0)continue;
                    if(buffer.size()+count>LocalHistory.MAX_BACKUP_BYTES)throw new IllegalStateException("Backup is larger than the 3 MB limit.");
                    buffer.write(chunk,0,count);
                }
                String json=StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
                        .decode(ByteBuffer.wrap(buffer.toByteArray())).toString();
                int restored=history.importJSON(json);
                new ResearchStore(this).clear();
                ResearchJob.schedule(this);
                onUi(()->{
                    rebuildHistory();
                    setOperation(Operation.IDLE,"Restored "+restored+" chat messages from your local backup.");
                });
            }catch(Exception error){
                onUi(()->setOperation(Operation.IDLE,"Backup restore failed; existing chat was kept: "+error.getMessage()));
            }
        });
    }
    private void exportHistory(){
        Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.setType("application/json");intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.putExtra(Intent.EXTRA_TITLE,"omniforge-android-conversations.json");
        startActivityForResult(intent,EXPORT_HISTORY);
    }
    private void writeExport(Uri uri){
        worker.execute(()->{
            try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
                if(out==null)throw new IllegalStateException("Cannot write to the selected location.");
                out.write(history.exportJSON().getBytes(StandardCharsets.UTF_8));
                out.flush();updateStatus("Conversation exported to your chosen file.");
            }catch(Exception error){updateStatus("Export failed: "+error.getMessage());}
        });
    }
    private void openNotes(){
        EditText note=new EditText(this);
        note.setText(getPreferences(MODE_PRIVATE).getString("notes",""));
        note.setHint("Private notes, plans, reminders and ideas");
        note.setMinLines(6);note.setGravity(Gravity.TOP);
        LinearLayout frame=column();frame.setPadding(dp(16),dp(6),dp(16),0);frame.addView(note);
        new AlertDialog.Builder(this).setTitle("Your private notes").setView(frame)
                .setPositiveButton("Save",(d,w)->{
                    boolean ok=getPreferences(MODE_PRIVATE).edit().putString("notes",note.getText().toString().substring(0,Math.min(note.length(),15000))).commit();
                    updateStatus(ok?"Notes saved privately on this device.":"Could not save your notes.");
                })
                .setNegativeButton("Cancel",null).show();
    }
    private void confirmClear(){
        if(operation!=Operation.IDLE)return;
        new AlertDialog.Builder(this).setTitle("Clear conversation?")
                .setMessage("This removes the saved local chat history. Export it first if you want to keep a copy.")
                .setPositiveButton("Clear",(d,w)->{
                    if(history.clear()){
                        new ResearchStore(this).clear();
                        rebuildHistory();
                        updateStatus("Conversation and saved research cleared.");
                    }
                    else updateStatus("Could not clear saved history.");
                })
                .setNegativeButton("Cancel",null).show();
    }
    @Override protected void onStop(){super.onStop();stopGeneration();}
    @Override protected void onDestroy(){
        stopGeneration();
        worker.execute(()->{if(ModelBridge.supported())ModelBridge.nativeRelease();});
        super.onDestroy();
    }
}
