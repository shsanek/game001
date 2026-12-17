// macOS-only off-screen test for the portable game. No window and no browser.
// Read actual projected vertices from the standalone WebAssembly build on stdin.
#define GL_SILENCE_DEPRECATION
#include <OpenGL/OpenGL.h>
#include <OpenGL/gl3.h>
#include <CoreGraphics/CoreGraphics.h>
#include <ImageIO/ImageIO.h>
#include <cassert>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <cstdlib>
#include <string>
#include <vector>
#include "../../view/view.h"

static GLuint program(std::string vertex,std::string fragment) {
    auto p=glCreateProgram();
    const auto add=[p](GLenum type,const std::string &body){
        auto s=glCreateShader(type);
        std::string text="#version 150 core\n"+body;
        auto src=text.c_str();
        glShaderSource(s,1,&src,nullptr);
        glCompileShader(s);
        int ready;
        glGetShaderiv(s,GL_COMPILE_STATUS,&ready);
        if(!ready){
            char msg[2048];
            glGetShaderInfoLog(s,sizeof msg,nullptr,msg);
            std::fprintf(stderr,"%s\n",msg);
            std::exit(1);
        }
        glAttachShader(p,s);
        glDeleteShader(s);
    };
    add(GL_VERTEX_SHADER,vertex);
    add(GL_FRAGMENT_SHADER,fragment);
    glBindAttribLocation(p,0,"p");
    glBindAttribLocation(p,1,"c");
    glLinkProgram(p);
    int ok;
    glGetProgramiv(p,GL_LINK_STATUS,&ok);
    assert(ok);
    return p;
}

static void png(const char *file,int w,int h){
    // Use 2x supersampling rather than depending on driver MSAA support.
    std::vector<uint8_t> pixels(w*h*4),small(w*h);
    glReadPixels(0,0,w,h,GL_RGBA,GL_UNSIGNED_BYTE,pixels.data());
    assert(glGetError()==GL_NO_ERROR);
    for(int y=0;y<h;y+=2)for(int x=0;x<w;x+=2){
        for(int ch=0;ch<4;++ch){
            auto *p=pixels.data()+((h-y-2)*w+x)*4+ch;
            small[(y*w/4+x/2)*4+ch]=(int(p[0])+p[4]+p[w*4]+p[w*4+4]+2)/4;
        }
    }
    auto rgb=CGColorSpaceCreateDeviceRGB();
    auto buf=CGDataProviderCreateWithData(nullptr,small.data(),small.size(),nullptr);
    auto img=CGImageCreate(w/2,h/2,8,32,w*2,rgb,kCGImageAlphaNoneSkipLast,buf,nullptr,false,kCGRenderingIntentDefault);
    auto url=CFURLCreateFromFileSystemRepresentation(nullptr,(const UInt8 *)file,strlen(file),false);
    auto dest=CGImageDestinationCreateWithURL(url,CFSTR("public.png"),1,nullptr);
    CGImageDestinationAddImage(dest,img,nullptr);
    assert(CGImageDestinationFinalize(dest));
    CFRelease(dest);CFRelease(url);CGImageRelease(img);CGDataProviderRelease(buf);CGColorSpaceRelease(rgb);
}
static uint32_t word(){
    uint32_t n=0;
    assert(fread(&n,4,1,stdin)==1);
    return n;
}
static std::string source(){
    unsigned n=word();
    assert(n<100000);
    std::string code(n,' ');
    assert(fread(code.data(),1,n,stdin)==n);
    return code;
}

int main(int argc,char **argv){
    assert(argc==2);
    auto w=word()*2,h=word()*2,count=word(),solid=word();
    assert(w<=8192 && h<=8192 && solid<=count && count<=1200000);
    auto skyV=source(),skyF=source(),solidV=source(),solidF=source();
    std::vector<Vertex> vertices(count);
    assert(fread(vertices.data(),sizeof(Vertex),count,stdin)==count);
    float camera[48]{};
    const auto n=fread(camera,sizeof(float),48,stdin);
    assert(n==0||n==8||n==48);
    CGLPixelFormatAttribute attributes[]={kCGLPFAOpenGLProfile,CGLPixelFormatAttribute(kCGLOGLPVersion_3_2_Core),CGLPixelFormatAttribute(0)};
    CGLPixelFormatObj fmt;
    CGLContextObj ctx;
    int formats;
    assert(CGLChoosePixelFormat(attributes,&fmt,&formats)==kCGLNoError && formats);
    assert(CGLCreateContext(fmt,nullptr,&ctx)==kCGLNoError);
    assert(CGLSetCurrentContext(ctx)==kCGLNoError);
    GLuint fbo,colors,depth,vao,buffer;
    glGenFramebuffers(1,&fbo);
    glBindFramebuffer(GL_FRAMEBUFFER,fbo);
    glGenRenderbuffers(1,&colors);glBindRenderbuffer(GL_RENDERBUFFER,colors);
    glRenderbufferStorage(GL_RENDERBUFFER,GL_RGBA8,w,h);
    glFramebufferRenderbuffer(GL_FRAMEBUFFER,GL_COLOR_ATTACHMENT0,GL_RENDERBUFFER,colors);
    glGenRenderbuffers(1,&depth);glBindRenderbuffer(GL_RENDERBUFFER,depth);
    glRenderbufferStorage(GL_RENDERBUFFER,GL_DEPTH_COMPONENT24,w,h);
    glFramebufferRenderbuffer(GL_FRAMEBUFFER,GL_DEPTH_ATTACHMENT,GL_RENDERBUFFER,depth);
    assert(glCheckFramebufferStatus(GL_FRAMEBUFFER)==GL_FRAMEBUFFER_COMPLETE);
    glViewport(0,0,w,h);
    glGenVertexArrays(1,&vao);
    glBindVertexArray(vao);
    auto sky=program(skyV,skyF);
    glUseProgram(sky);
    glUniform2f(glGetUniformLocation(sky,"size"),w,h);
    glUniform1f(glGetUniformLocation(sky,"fieldSeed"),camera[46]);
    glDrawArrays(GL_TRIANGLES,0,3);
    auto batch=program(solidV,solidF);
    glUseProgram(batch);
    glUniform4fv(glGetUniformLocation(batch,"projection"),1,camera);
    glUniform4fv(glGetUniformLocation(batch,"viewpoint"),1,camera+4);
    glUniform4fv(glGetUniformLocation(batch,"lighting[0]"),10,camera+8);
    glUniform1i(glGetUniformLocation(batch,"solidCount"),solid);
    glGenBuffers(1,&buffer);
    glBindBuffer(GL_ARRAY_BUFFER,buffer);
    glBufferData(GL_ARRAY_BUFFER,vertices.size()*sizeof(Vertex),vertices.data(),GL_STREAM_DRAW);
    glEnableVertexAttribArray(0);glEnableVertexAttribArray(1);
    glVertexAttribPointer(0,3,GL_FLOAT,GL_FALSE,16,nullptr);
    glVertexAttribPointer(1,4,GL_UNSIGNED_BYTE,GL_TRUE,16,(void *)12);
    glClear(GL_DEPTH_BUFFER_BIT);
    glEnable(GL_DEPTH_TEST);
    glDepthFunc(GL_LEQUAL);
    // WebGL keeps the opaque sky texture in unit zero. Bind a complete
    // placeholder here too while the sun pass writes to the depth map.
    GLuint placeholder;
    glGenTextures(1,&placeholder);
    glBindTexture(GL_TEXTURE_2D,placeholder);
    glTexImage2D(GL_TEXTURE_2D,0,GL_RGBA8,1,1,0,GL_RGBA,GL_UNSIGNED_BYTE,nullptr);
    glTexParameteri(GL_TEXTURE_2D,GL_TEXTURE_MIN_FILTER,GL_NEAREST);
    const auto first=vertices.front().rgba>>24;
    glUniform1f(glGetUniformLocation(batch,"environment"),float(first));
    if((first>=201 && first<=232)||first==243||first==247){
        GLuint light,shadow;
        glGenFramebuffers(1,&light);
        glBindFramebuffer(GL_FRAMEBUFFER,light);
        glGenTextures(1,&shadow);
        glActiveTexture(GL_TEXTURE1);
        glBindTexture(GL_TEXTURE_2D,shadow);
        glTexImage2D(GL_TEXTURE_2D,0,GL_DEPTH_COMPONENT24,1536,1536,0,GL_DEPTH_COMPONENT,GL_UNSIGNED_INT,nullptr);
        glTexParameteri(GL_TEXTURE_2D,GL_TEXTURE_MIN_FILTER,GL_NEAREST);
        glTexParameteri(GL_TEXTURE_2D,GL_TEXTURE_MAG_FILTER,GL_NEAREST);
        glFramebufferTexture2D(GL_FRAMEBUFFER,GL_DEPTH_ATTACHMENT,GL_TEXTURE_2D,shadow,0);
        glDrawBuffer(GL_NONE);glReadBuffer(GL_NONE);
        assert(glCheckFramebufferStatus(GL_FRAMEBUFFER)==GL_FRAMEBUFFER_COMPLETE);
        glViewport(0,0,1536,1536);
        glClear(GL_DEPTH_BUFFER_BIT);
        glUniform1i(glGetUniformLocation(batch,"lightPass"),1);
        glDrawArrays(GL_TRIANGLES,0,solid);
        glBindFramebuffer(GL_FRAMEBUFFER,fbo);
        glViewport(0,0,w,h);
        glUniform1i(glGetUniformLocation(batch,"lightPass"),0);
        glUniform1i(glGetUniformLocation(batch,"occlusion"),1);
    }
    glDrawArrays(GL_TRIANGLES,0,solid);
    glDepthMask(GL_FALSE);
    glEnable(GL_BLEND);
    glBlendFunc(GL_ONE,GL_ONE_MINUS_SRC_ALPHA);
    glDrawArrays(GL_TRIANGLES,solid,count-solid);
    png(argv[1],w,h);
    CGLSetCurrentContext(nullptr);
    CGLDestroyContext(ctx);
    CGLDestroyPixelFormat(fmt);
}
